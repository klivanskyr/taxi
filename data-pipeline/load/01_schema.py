"""Create (or recreate) all PostgreSQL tables.

Run this first. It drops and recreates tables so it is idempotent.
"""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from load.config import pg_conn

DDL = """
DROP TABLE IF EXISTS anomalies CASCADE;
DROP TABLE IF EXISTS daily_stats CASCADE;
DROP TABLE IF EXISTS trips CASCADE;
DROP TABLE IF EXISTS zones CASCADE;

CREATE TABLE zones (
    id           INTEGER PRIMARY KEY,
    name         VARCHAR(255) NOT NULL,
    borough      VARCHAR(100) NOT NULL,
    service_zone VARCHAR(100) NOT NULL,
    trip_count   INTEGER       DEFAULT 0,
    avg_fare     NUMERIC(10,2) DEFAULT 0
);

CREATE TABLE trips (
    id               BIGSERIAL PRIMARY KEY,
    vendor           VARCHAR(100),
    pickup_datetime  TIMESTAMP NOT NULL,
    dropoff_datetime TIMESTAMP NOT NULL,
    pickup_zone_id   INTEGER REFERENCES zones(id),
    dropoff_zone_id  INTEGER REFERENCES zones(id),
    passenger_count  INTEGER       DEFAULT 1,
    trip_distance    NUMERIC(10,3),
    fare_amount      NUMERIC(10,2),
    tip_amount       NUMERIC(10,2),
    total_amount     NUMERIC(10,2),
    payment_type     VARCHAR(50)   DEFAULT 'Unknown'
);
CREATE INDEX idx_trips_pickup_zone  ON trips(pickup_zone_id);
CREATE INDEX idx_trips_dropoff_zone ON trips(dropoff_zone_id);
CREATE INDEX idx_trips_pickup_dt    ON trips(pickup_datetime);
CREATE INDEX idx_trips_vendor       ON trips(vendor);

CREATE TABLE daily_stats (
    date          DATE PRIMARY KEY,
    year          INTEGER       NOT NULL,
    month         INTEGER       NOT NULL,
    month_name    VARCHAR(20)   NOT NULL,
    day_of_week   VARCHAR(20)   NOT NULL,
    trip_count    INTEGER       NOT NULL,
    avg_fare      NUMERIC(10,2) NOT NULL,
    total_revenue NUMERIC(15,2) NOT NULL
);

CREATE TABLE anomalies (
    id                   VARCHAR(20) PRIMARY KEY,
    type                 VARCHAR(50)   NOT NULL,
    severity             VARCHAR(20)   NOT NULL,
    zone_id              INTEGER REFERENCES zones(id),
    zone_name            VARCHAR(255)  NOT NULL,
    borough              VARCHAR(100)  NOT NULL,
    description          TEXT          NOT NULL,
    detected_at          TIMESTAMP     NOT NULL,
    trip_count_deviation NUMERIC(10,3),
    fare_deviation       NUMERIC(10,3)
);
"""


def main():
    conn = pg_conn()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(DDL)
        print("Schema created successfully.")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
