"""Detect statistical anomalies from trip data and load into anomalies table.

Anomaly types detected:
  surge      - zones with daily trip count > 2.0 std devs above that zone's mean
  dropout    - zones with daily trip count < -1.5 std devs below that zone's mean
  fare_spike - zones with daily avg_fare > 2.0 std devs above that zone's mean
  fraud      - zones with suspiciously short trips + high fares (clustered)
  weather    - citywide dates where trip_count > 1.5 std devs below daily mean

Severity is assigned by z-score magnitude:
  |z| >= 3.0  → critical
  |z| >= 2.5  → high
  |z| >= 2.0  → medium
  else        → low (used for threshold crossings with insufficient data)
"""
import sys
import os
import psycopg2
import psycopg2.extras
import pandas as pd
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from load.config import pg_conn

INSERT_SQL = """
INSERT INTO anomalies
    (id, type, severity, zone_id, zone_name, borough,
     description, detected_at, trip_count_deviation, fare_deviation)
VALUES %s
ON CONFLICT (id) DO NOTHING;
"""


def z_score(val, mean, std):
    if std == 0 or std is None or np.isnan(std):
        return 0.0
    return (val - mean) / std


def severity_from_z(abs_z):
    if abs_z >= 3.0:
        return "critical"
    if abs_z >= 2.5:
        return "high"
    if abs_z >= 2.0:
        return "medium"
    return "low"


def main():
    conn = pg_conn()
    try:
        # ------------------------------------------------------------------
        # 1. Load daily per-zone stats
        # ------------------------------------------------------------------
        print("Loading daily per-zone stats ...")
        daily_zone = pd.read_sql_query(
            """
            SELECT
                DATE(pickup_datetime)                       AS date,
                pickup_zone_id                              AS zone_id,
                COUNT(*)                                    AS trip_count,
                ROUND(AVG(fare_amount)::NUMERIC, 4)        AS avg_fare
            FROM trips
            WHERE pickup_zone_id IS NOT NULL
            GROUP BY 1, 2
            ORDER BY 1, 2
            """,
            conn,
        )
        daily_zone["date"] = pd.to_datetime(daily_zone["date"])
        daily_zone["trip_count"] = daily_zone["trip_count"].astype(float)
        daily_zone["avg_fare"]   = daily_zone["avg_fare"].astype(float)

        # ------------------------------------------------------------------
        # 2. Load zone info for descriptions
        # ------------------------------------------------------------------
        zone_info = pd.read_sql_query(
            "SELECT id, name, borough FROM zones", conn
        ).set_index("id")

        # ------------------------------------------------------------------
        # 3. Per-zone mean / std
        # ------------------------------------------------------------------
        zone_stats = daily_zone.groupby("zone_id").agg(
            tc_mean=("trip_count", "mean"),
            tc_std =("trip_count", "std"),
            fa_mean=("avg_fare",   "mean"),
            fa_std =("avg_fare",   "std"),
        )

        # ------------------------------------------------------------------
        # 4. Citywide daily totals (for weather detection)
        # ------------------------------------------------------------------
        citywide = daily_zone.groupby("date")["trip_count"].sum().reset_index()
        citywide.columns = ["date", "total_trips"]
        cw_mean = citywide["total_trips"].mean()
        cw_std  = citywide["total_trips"].std()

        # ------------------------------------------------------------------
        # 5. Detect anomalies
        # ------------------------------------------------------------------
        anomalies = []
        counter   = 0

        def next_id():
            nonlocal counter
            counter += 1
            return f"A-{counter:04d}"

        # ---- Surge & Dropout & Fare spike --------------------------------
        for _, row in daily_zone.iterrows():
            zid  = int(row["zone_id"])
            date = row["date"]
            tc   = float(row["trip_count"])
            fa   = float(row["avg_fare"])

            if zid not in zone_stats.index:
                continue
            st = zone_stats.loc[zid]

            tc_z = z_score(tc, st["tc_mean"], st["tc_std"])
            fa_z = z_score(fa, st["fa_mean"], st["fa_std"])

            zone_name = zone_info.loc[zid, "name"] if zid in zone_info.index else f"Zone {zid}"
            borough   = zone_info.loc[zid, "borough"] if zid in zone_info.index else "Unknown"

            detected_at = pd.Timestamp(date).replace(hour=0, minute=0, second=0).to_pydatetime()

            # Surge
            if tc_z >= 2.0:
                sev = severity_from_z(tc_z)
                pct = int(round((tc / float(st["tc_mean"]) - 1) * 100))
                anomalies.append((
                    next_id(), "surge", sev, zid, str(zone_name), str(borough),
                    f"Trip count {tc_z:.1f}σ above zone average on {date.strftime('%Y-%m-%d')} "
                    f"({tc:.0f} trips vs avg {st['tc_mean']:.0f}, +{pct}%).",
                    detected_at,
                    float(round(tc / float(st["tc_mean"]), 3)),
                    float(round(fa / float(st["fa_mean"]), 3)) if float(st["fa_mean"]) > 0 else 1.0,
                ))

            # Dropout
            elif tc_z <= -1.5:
                sev = severity_from_z(abs(tc_z))
                pct = int(round((1 - tc / float(st["tc_mean"])) * 100))
                anomalies.append((
                    next_id(), "dropout", sev, zid, str(zone_name), str(borough),
                    f"Trip count {abs(tc_z):.1f}σ below zone average on {date.strftime('%Y-%m-%d')} "
                    f"({tc:.0f} trips vs avg {st['tc_mean']:.0f}, -{pct}%).",
                    detected_at,
                    float(round(tc / float(st["tc_mean"]), 3)),
                    float(round(fa / float(st["fa_mean"]), 3)) if float(st["fa_mean"]) > 0 else 1.0,
                ))

            # Fare spike
            if fa_z >= 2.0:
                sev = severity_from_z(fa_z)
                pct = int(round((fa / float(st["fa_mean"]) - 1) * 100))
                anomalies.append((
                    next_id(), "fare_spike", sev, zid, str(zone_name), str(borough),
                    f"Average fare {fa_z:.1f}σ above zone baseline on {date.strftime('%Y-%m-%d')} "
                    f"(${fa:.2f} vs avg ${st['fa_mean']:.2f}, +{pct}%).",
                    detected_at,
                    float(round(tc / float(st["tc_mean"]), 3)) if float(st["tc_mean"]) > 0 else 1.0,
                    float(round(fa / float(st["fa_mean"]), 3)),
                ))

        # ---- Fraud: zones with suspicious short-distance high-fare trips --
        print("Detecting fraud anomalies ...")
        fraud_df = pd.read_sql_query(
            """
            SELECT
                pickup_zone_id                       AS zone_id,
                COUNT(*)                             AS suspect_count,
                AVG(fare_amount)                     AS avg_suspect_fare,
                MIN(pickup_datetime)                 AS first_seen
            FROM trips
            WHERE trip_distance < 0.2
              AND fare_amount > 30
              AND pickup_zone_id IS NOT NULL
            GROUP BY pickup_zone_id
            HAVING COUNT(*) >= 3
            ORDER BY suspect_count DESC
            LIMIT 20
            """,
            conn,
        )
        for _, row in fraud_df.iterrows():
            zid  = int(row["zone_id"])
            cnt  = int(row["suspect_count"])
            fare = float(row["avg_suspect_fare"])
            zone_name = zone_info.loc[zid, "name"] if zid in zone_info.index else f"Zone {zid}"
            borough   = zone_info.loc[zid, "borough"] if zid in zone_info.index else "Unknown"
            detected_at = pd.Timestamp(row["first_seen"]).replace(hour=0, minute=0).to_pydatetime()

            sev = "critical" if cnt >= 20 else ("high" if cnt >= 10 else "medium")
            anomalies.append((
                next_id(), "fraud", sev, zid, str(zone_name), str(borough),
                f"{cnt} trips with distance <0.2 mi and fare >${30:.0f} detected "
                f"(avg fare ${fare:.2f}). Suspected meter manipulation.",
                detected_at,
                1.0,
                float(round(fare / 10, 3)),  # deviation vs typical short-trip fare
            ))

        # ---- Weather: citywide low-volume dates ---------------------------
        print("Detecting weather anomalies ...")
        for _, row in citywide.iterrows():
            total = float(row["total_trips"])
            cw_z  = z_score(total, cw_mean, cw_std)
            if cw_z <= -1.5:
                date = row["date"]
                sev  = severity_from_z(abs(cw_z))
                pct  = round((1 - total / cw_mean) * 100)
                detected_at = pd.Timestamp(date).replace(hour=0, minute=0, second=0).to_pydatetime()
                anomalies.append((
                    next_id(), "weather", sev, None, "Citywide", "All Boroughs",
                    f"Citywide trip count {abs(cw_z):.1f}σ below average on "
                    f"{date.strftime('%Y-%m-%d')} ({total:.0f} vs avg {cw_mean:.0f}, "
                    f"-{pct}%). Possible severe weather event.",
                    detected_at,
                    float(round(total / float(cw_mean), 3)),
                    1.0,
                ))

        print(f"Total anomalies detected: {len(anomalies)}")

        # ------------------------------------------------------------------
        # 6. Insert into anomalies table
        # ------------------------------------------------------------------
        with conn:
            with conn.cursor() as cur:
                psycopg2.extras.execute_values(cur, INSERT_SQL, anomalies)

        print(f"Inserted {len(anomalies)} anomalies. Done.")

    finally:
        conn.close()


if __name__ == "__main__":
    main()
