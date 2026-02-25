"""Aggregate daily statistics from the trips table and load into daily_stats."""
import sys
import os
import calendar

import psycopg2.extras

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from load.config import pg_conn

MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]
DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

AGG_SQL = """
SELECT
    DATE(pickup_datetime)                         AS date,
    COUNT(*)                                      AS trip_count,
    ROUND(AVG(fare_amount)::NUMERIC, 2)           AS avg_fare,
    ROUND(SUM(total_amount)::NUMERIC, 2)          AS total_revenue
FROM trips
GROUP BY DATE(pickup_datetime)
ORDER BY date;
"""

INSERT_SQL = """
INSERT INTO daily_stats (date, year, month, month_name, day_of_week,
                         trip_count, avg_fare, total_revenue)
VALUES %s
ON CONFLICT (date) DO UPDATE
    SET trip_count    = EXCLUDED.trip_count,
        avg_fare      = EXCLUDED.avg_fare,
        total_revenue = EXCLUDED.total_revenue;
"""


def main():
    conn = pg_conn()
    try:
        print("Aggregating daily stats from trips table ...")
        with conn.cursor() as cur:
            cur.execute(AGG_SQL)
            rows = cur.fetchall()

        print(f"  Found {len(rows)} distinct days.")

        records = []
        for date, trip_count, avg_fare, total_revenue in rows:
            year        = date.year
            month       = date.month
            month_name  = MONTH_NAMES[month - 1]
            # Python weekday(): Monday=0 ... Sunday=6
            day_of_week = DAY_NAMES[date.weekday()]

            records.append((
                date, year, month, month_name, day_of_week,
                int(trip_count),
                float(avg_fare),
                float(total_revenue),
            ))

        with conn:
            with conn.cursor() as cur:
                psycopg2.extras.execute_values(cur, INSERT_SQL, records)

        print(f"Inserted {len(records)} daily stat rows. Done.")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
