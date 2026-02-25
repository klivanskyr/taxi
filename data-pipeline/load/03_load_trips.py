"""Load FHVHV trip data from processed MinIO parquet into PostgreSQL trips table.

Streams the latest version of the processed parquet using pyarrow in 50K-row
batches and bulk-inserts via psycopg2.extras.execute_values.

After all trips are inserted, updates zones.trip_count and zones.avg_fare
from the loaded data.
"""
import io
import sys
import os
import tempfile

import pyarrow.parquet as pq
import psycopg2.extras

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from load.config import s3_client, pg_conn, PROCESSED_BUCKET

PREFIX = "taxi/fhvhv_tripdata_clean/"
BATCH_SIZE = 50_000

VENDOR_MAP = {
    "HV0002": "Juno",
    "HV0003": "Uber",
    "HV0004": "Via",
    "HV0005": "Lyft",
}

INSERT_SQL = """
INSERT INTO trips (
    vendor, pickup_datetime, dropoff_datetime,
    pickup_zone_id, dropoff_zone_id,
    passenger_count, trip_distance,
    fare_amount, tip_amount, total_amount,
    payment_type
) VALUES %s
"""

UPDATE_ZONE_STATS_SQL = """
UPDATE zones z
SET
    trip_count = s.cnt,
    avg_fare   = s.avg_fare
FROM (
    SELECT
        pickup_zone_id,
        COUNT(*)                              AS cnt,
        ROUND(AVG(fare_amount)::NUMERIC, 2)   AS avg_fare
    FROM trips
    WHERE pickup_zone_id IS NOT NULL
    GROUP BY pickup_zone_id
) s
WHERE z.id = s.pickup_zone_id;
"""


def list_latest_version(s3):
    """Return sorted list of object keys in the latest version folder."""
    result = s3.list_objects_v2(Bucket=PROCESSED_BUCKET, Prefix=PREFIX, Delimiter="/")
    folders = sorted(
        p["Prefix"] for p in result.get("CommonPrefixes", [])
    )
    if not folders:
        raise RuntimeError(f"No processed parquet found at s3://{PROCESSED_BUCKET}/{PREFIX}")
    latest = folders[-1]
    print(f"  Latest version folder: {latest}")

    # List all parquet files in that folder
    all_keys = []
    paginator = s3.get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=PROCESSED_BUCKET, Prefix=latest):
        for obj in page.get("Contents", []):
            key = obj["Key"]
            if key.endswith(".parquet"):
                all_keys.append(key)
    return all_keys


def row_to_tuple(row):
    """Convert a dict row from parquet to a tuple for INSERT."""
    license_num = row.get("hvfhs_license_num") or ""
    vendor = VENDOR_MAP.get(str(license_num).strip(), str(license_num).strip())

    pu_id = row.get("pulocationid")
    do_id = row.get("dolocationid")

    # Skip rows with missing or out-of-range zone IDs
    try:
        pu_id = int(pu_id)
        do_id = int(do_id)
    except (TypeError, ValueError):
        return None
    if not (1 <= pu_id <= 263) or not (1 <= do_id <= 263):
        return None

    pickup_dt  = row.get("pickup_datetime")
    dropoff_dt = row.get("dropoff_datetime")
    if pickup_dt is None or dropoff_dt is None:
        return None

    trip_miles = row.get("trip_miles") or 0.0
    fare       = row.get("base_passenger_fare") or 0.0
    tips       = row.get("tips") or 0.0
    tolls      = row.get("tolls") or 0.0
    bcf        = row.get("bcf") or 0.0
    sales_tax  = row.get("sales_tax") or 0.0
    cong_sur   = row.get("congestion_surcharge") or 0.0
    airport    = row.get("airport_fee") or 0.0
    total      = fare + tips + tolls + bcf + sales_tax + cong_sur + airport

    return (
        vendor,
        pickup_dt,
        dropoff_dt,
        pu_id,
        do_id,
        1,           # passenger_count (not in FHVHV)
        round(float(trip_miles), 3),
        round(float(fare), 2),
        round(float(tips), 2),
        round(float(total), 2),
        "Unknown",   # payment_type (not in FHVHV)
    )


def main():
    s3 = s3_client()

    print("Listing latest processed parquet files ...")
    keys = list_latest_version(s3)
    print(f"  Found {len(keys)} parquet file(s).")

    conn = pg_conn()
    conn.autocommit = False

    total_inserted = 0
    total_skipped  = 0

    try:
        for file_idx, key in enumerate(keys, 1):
            print(f"\nProcessing file {file_idx}/{len(keys)}: {key}")

            # Download parquet file to a temp file
            with tempfile.NamedTemporaryFile(suffix=".parquet", delete=False) as tmp:
                tmp_path = tmp.name

            try:
                s3.download_file(PROCESSED_BUCKET, key, tmp_path)

                pf = pq.ParquetFile(tmp_path)
                num_row_groups = pf.metadata.num_row_groups
                print(f"  Row groups: {num_row_groups}, "
                      f"total rows: {pf.metadata.num_rows:,}")

                batch_rows = []
                batch_num  = 0

                for rg in range(num_row_groups):
                    table = pf.read_row_group(rg)
                    records = table.to_pylist()

                    for record in records:
                        t = row_to_tuple(record)
                        if t is None:
                            total_skipped += 1
                            continue
                        batch_rows.append(t)

                        if len(batch_rows) >= BATCH_SIZE:
                            with conn.cursor() as cur:
                                psycopg2.extras.execute_values(cur, INSERT_SQL, batch_rows)
                            conn.commit()
                            total_inserted += len(batch_rows)
                            batch_num += 1
                            print(f"    Batch {batch_num}: inserted {len(batch_rows):,} rows "
                                  f"(total so far: {total_inserted:,})")
                            batch_rows = []

                # Flush remaining rows
                if batch_rows:
                    with conn.cursor() as cur:
                        psycopg2.extras.execute_values(cur, INSERT_SQL, batch_rows)
                    conn.commit()
                    total_inserted += len(batch_rows)
                    batch_num += 1
                    print(f"    Final batch {batch_num}: inserted {len(batch_rows):,} rows "
                          f"(total so far: {total_inserted:,})")

            finally:
                os.unlink(tmp_path)

        print(f"\nAll files processed.")
        print(f"  Total inserted: {total_inserted:,}")
        print(f"  Total skipped (bad zone IDs): {total_skipped:,}")

        print("\nUpdating zone trip_count and avg_fare ...")
        with conn.cursor() as cur:
            cur.execute(UPDATE_ZONE_STATS_SQL)
        conn.commit()
        print("Zone stats updated. Done.")

    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()
