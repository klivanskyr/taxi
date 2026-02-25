"""Load NYC taxi zones from taxi_zone_lookup.csv in MinIO into PostgreSQL zones table."""
import io
import sys
import os
import pandas as pd
import psycopg2.extras

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from load.config import s3_client, pg_conn, RAW_BUCKET

CSV_KEY = "taxi/taxi_zone_lookup.csv"


def main():
    s3 = s3_client()

    print(f"Downloading s3://{RAW_BUCKET}/{CSV_KEY} ...")
    obj = s3.get_object(Bucket=RAW_BUCKET, Key=CSV_KEY)
    df = pd.read_csv(io.BytesIO(obj["Body"].read()))

    # Keep only valid zone IDs 1-263
    df = df[df["LocationID"].between(1, 263)].copy()
    df = df.reset_index(drop=True)
    print(f"  {len(df)} zones to insert.")

    rows = [
        (
            int(row["LocationID"]),
            str(row["Zone"]),
            str(row["Borough"]),
            str(row["service_zone"]),
        )
        for _, row in df.iterrows()
    ]

    conn = pg_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                psycopg2.extras.execute_values(
                    cur,
                    """
                    INSERT INTO zones (id, name, borough, service_zone)
                    VALUES %s
                    ON CONFLICT (id) DO UPDATE
                        SET name = EXCLUDED.name,
                            borough = EXCLUDED.borough,
                            service_zone = EXCLUDED.service_zone
                    """,
                    rows,
                )
        print(f"Inserted {len(rows)} zones. Done.")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
