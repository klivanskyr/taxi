# NYC Taxi Explorer — Data Pipeline

> Last updated: 2026-02-25

---

## Overview

Two-stage pipeline:
1. **Extract + Transform** (Apache Spark + MinIO) — raw files → processed parquet/GeoJSON in object storage
2. **Load** (Python + psycopg2) — processed data → PostgreSQL tables

---

## MinIO Bucket Layout

```
raw/                                                # Stage 1 source
└── taxi/
    ├── fhvhv_tripdata_2024-01.parquet              # ~472 MB, ~19.6M FHVHV trips
    ├── taxi_zone_lookup.csv                        # 264 rows (LocationID, Borough, Zone, service_zone)
    ├── taxi_zones.shp                              # NYC zone shapefile (5 components)
    ├── taxi_zones.shx
    ├── taxi_zones.dbf
    ├── taxi_zones.prj
    └── taxi_zones.cpg

processed/                                          # Stage 1 output (versioned)
└── taxi/
    ├── fhvhv_tripdata_clean/
    │   └── v=<ISO-timestamp>/
    │       ├── part-00000-*.snappy.parquet         # 16 part files
    │       └── _MANIFEST.json
    └── taxi_zones_geo/
        └── v=<ISO-timestamp>/
            ├── taxi_zones_geo.geojson
            └── _MANIFEST.json
```

Versioned folders use ISO timestamps (`v=2026-02-24T221835Z`). Code always picks the **lexicographically last** version.

---

## Stage 1: Extract + Transform (Spark)

Run inside the `deepfeat-spark` Docker container:

```bash
docker exec -it deepfeat-spark /opt/spark/bin/spark-submit /workspace/data-pipeline/extract.py
docker exec -it deepfeat-spark /opt/spark/bin/spark-submit /workspace/data-pipeline/transform_parquet.py
docker exec -it deepfeat-spark /opt/spark/bin/spark-submit /workspace/data-pipeline/transform_geo.py
```

| Script | What it does |
|---|---|
| `extract.py` | Uploads everything in `data/` → `s3://raw/taxi/` |
| `transform_parquet.py` | Reads raw parquet via Spark, lowercases all column names, writes to `s3a://processed/taxi/fhvhv_tripdata_clean/v=<ts>/`, generates `_MANIFEST.json` |
| `transform_geo.py` | Downloads shapefile from MinIO, GeoPandas reprojection to WGS84, uploads GeoJSON to `s3://processed/taxi/taxi_zones_geo/v=<ts>/taxi_zones_geo.geojson` |
| `print.py` | Debug: prints Spark schema + 5 sample rows |

Spark connects to MinIO via S3A filesystem (`spark.hadoop.fs.s3a.endpoint = http://minio:9000`).

---

## Stage 2: Load (Python, runs on host)

**Location:** `data-pipeline/load/`
**Run from:** `data-pipeline/` directory on the **host** machine (not inside Docker).

```bash
cd data-pipeline
python load/run_all.py
```

Scripts connect to MinIO at `localhost:9000` and Postgres at `localhost:5432`.

### Script sequence

| Script | Time | Result |
|---|---|---|
| `01_schema.py` | <1s | Drops + recreates all 4 tables |
| `02_load_zones.py` | <1s | 263 zones inserted |
| `03_load_trips.py` | ~30 min | 18,922,250 trips inserted in 50K-row batches; then zone stats updated |
| `04_load_daily_stats.py` | ~3s | 31 daily stat rows inserted |
| `05_load_anomalies.py` | ~60s | 928 anomalies inserted |

Re-running `run_all.py` will **drop and recreate** all tables (idempotent).

---

## FHVHV Column Mapping (parquet → trips table)

| Parquet column (lowercased) | trips column | Transform |
|---|---|---|
| `hvfhs_license_num` | `vendor` | HV0002→Juno, HV0003→Uber, HV0004→Via, HV0005→Lyft |
| `pickup_datetime` | `pickup_datetime` | direct |
| `dropoff_datetime` | `dropoff_datetime` | direct |
| `pulocationid` | `pickup_zone_id` | direct (int); rows outside 1–263 skipped |
| `dolocationid` | `dropoff_zone_id` | direct (int); rows outside 1–263 skipped |
| *(absent)* | `passenger_count` | hardcoded 1 |
| `trip_miles` | `trip_distance` | direct |
| `base_passenger_fare` | `fare_amount` | direct |
| `tips` | `tip_amount` | direct |
| `base_passenger_fare + tolls + bcf + sales_tax + congestion_surcharge + airport_fee + tips` | `total_amount` | summed |
| *(absent)* | `payment_type` | hardcoded "Unknown" |

~741,680 rows were skipped for having NULL or out-of-range zone IDs.

---

## Anomaly Detection (`05_load_anomalies.py`)

Detects 5 anomaly types using z-score statistics on the loaded trip data.

### Surge / Dropout / Fare Spike
1. Aggregate trips → daily per-zone `(date, zone_id, trip_count, avg_fare)`
2. Compute per-zone mean and std over all 31 days
3. Compute z-score for each `(date, zone_id)` pair
4. Flag:
   - `surge`: `trip_count_z >= 2.0`
   - `dropout`: `trip_count_z <= -1.5`
   - `fare_spike`: `avg_fare_z >= 2.0`

### Fraud
SQL query: zones with ≥3 trips where `trip_distance < 0.2 mi` AND `fare_amount > $30`. Top 20 zones by suspect count.

### Weather
Dates where **citywide** daily trip count z-score ≤ -1.5 (entire city significantly below average).

### Severity mapping
| z-score | severity |
|---|---|
| ≥ 3.0 | critical |
| ≥ 2.5 | high |
| ≥ 2.0 | medium |
| < 2.0 | low |

---

## Python Dependencies (host environment)

```
boto3            # MinIO/S3 client (already present)
geopandas        # shapefile processing (already present)
psycopg2-binary  # PostgreSQL driver
pyarrow          # read parquet without Spark
pandas           # DataFrame operations
scipy            # z-score (scipy.stats) — used indirectly via numpy
```

Install: `pip install psycopg2-binary pyarrow pandas scipy`

---

## Connection Config (`data-pipeline/load/config.py`)

Reads from environment variables with defaults matching `.env`:

| Variable | Default |
|---|---|
| `MINIO_ENDPOINT` | `http://localhost:9000` |
| `MINIO_ROOT_USER` | `minio` |
| `MINIO_ROOT_PASSWORD` | `minio123` |
| `PG_HOST` | `localhost` |
| `PG_PORT` | `5432` |
| `POSTGRES_DB` | `db` |
| `POSTGRES_USER` | `user` |
| `POSTGRES_PASSWORD` | `password123` |
