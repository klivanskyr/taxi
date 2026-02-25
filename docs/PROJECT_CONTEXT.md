# NYC Taxi Explorer — Project Context

> Last updated: 2026-02-25
> Purpose: Give future Claude sessions enough context to continue work without re-reading every file.

---

## Overview

A **Next.js 16 + Leaflet** web application that visualises NYC FHVHV (For-Hire Vehicle High Volume — Uber/Lyft/Juno/Via) trip data for **January 2024** on an interactive satellite map. PostgreSQL is **fully connected** with real data. All API routes query the database.

---

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router), React 19 |
| Language | TypeScript 5, strict mode |
| Styling | Tailwind CSS v4 |
| Map | Leaflet 1.9 + react-leaflet 5 |
| Object storage | MinIO (S3-compatible) — GeoJSON + raw/processed parquet live here |
| Database | PostgreSQL 17 — **connected, real data loaded** |
| DB client (web) | `pg` (node-postgres) Pool, singleton in `web-app/lib/db.ts` |
| DB admin UI | pgAdmin 4 — `http://localhost:5050` (admin@admin.com / admin) |
| Fonts | Geist Sans / Geist Mono |

---

## Directory Structure

```
taxi/
├── .env                        ← MinIO + Spark + Postgres credentials (Docker)
├── docker-compose.yml          ← spark, minio, postgres, pgadmin services
├── Dockerfile                  ← Spark image with boto3 + hadoop-aws JARs
├── data/                       ← raw source files (gitignored, large)
│   ├── fhvhv_tripdata_2024-01.parquet   (~472 MB, ~19.6M rows)
│   ├── taxi_zone_lookup.csv
│   └── taxi_zones.*            (shapefile components)
├── data-pipeline/
│   ├── extract.py              ← uploads data/ to MinIO raw bucket
│   ├── spark_setup.py          ← Spark session config (connects to MinIO via S3A)
│   ├── transform_parquet.py    ← lowercases columns, writes to processed/ bucket
│   ├── transform_geo.py        ← shapefile → GeoJSON, reprojects to WGS84
│   ├── print.py                ← Spark debug: schema + sample rows
│   └── load/                   ← ★ NEW: PostgreSQL loading scripts
│       ├── config.py           ← MinIO + Postgres connection helpers
│       ├── 01_schema.py        ← DROP + CREATE all tables (idempotent)
│       ├── 02_load_zones.py    ← 263 zones from MinIO CSV
│       ├── 03_load_trips.py    ← 18.9M FHVHV trips from MinIO parquet
│       ├── 04_load_daily_stats.py  ← aggregates trips → daily_stats table
│       ├── 05_load_anomalies.py    ← statistical anomaly detection
│       └── run_all.py          ← orchestrates steps 01–05
├── docs/
│   ├── PROJECT_CONTEXT.md      ← this file
│   └── DATA_PIPELINE.md        ← data pipeline and DB schema details
└── web-app/
    ├── .env.local              ← MINIO_* + DATABASE_URL
    ├── lib/
    │   └── db.ts               ← ★ NEW: singleton pg.Pool
    └── app/
        ├── page.tsx            ← root layout; holds fromZoneId / toZoneId state
        ├── layout.tsx          ← HTML shell, Geist fonts
        ├── globals.css         ← Tailwind base + .custom-scrollbar
        ├── types/
        │   └── index.ts        ← SidebarItem, PaginatedResponse<T>, Trip, Zone, DateEntry, Anomaly
        ├── api/
        │   ├── geojson/route.ts    ← fetches taxi zone GeoJSON from MinIO (unchanged)
        │   ├── trips/route.ts      ← ★ real SQL: trips JOIN zones × 2
        │   ├── zones/route.ts      ← ★ real SQL: zones table
        │   ├── dates/route.ts      ← ★ real SQL: daily_stats table
        │   └── anomalies/route.ts  ← ★ real SQL: anomalies table
        └── components/
            ├── LeftSidebar.tsx     ← 64px icon nav: Trips | Zones | Dates | Anomalies
            ├── SubSidebar.tsx      ← 320px slide-in panel
            ├── MapComponent.tsx    ← Leaflet map + zone highlighting + cross-zone arc
            └── panels/
                ├── TripsPanel.tsx
                ├── ZonesPanel.tsx
                ├── DatesPanel.tsx
                └── AnomaliesPanel.tsx
```

---

## Layout

```
┌──────┬──────────────┬──────────────────────────────────┐
│ Left │  Sub-sidebar │          Leaflet Map             │
│ nav  │  (320 px)    │                                  │
│ 64px │  slide-in    │   satellite + label tiles        │
│      │              │   zone GeoJSON overlay           │
│      │              │   arc + markers (cross-zone)     │
│      │              │             [recenter ⊕] top-right│
└──────┴──────────────┴──────────────────────────────────┘
```

---

## State Flow

```
page.tsx
  fromZoneId: number | null  ─────────────────────────────► MapComponent
  toZoneId:   number | null  ─────────────────────────────►   EffectsController (zone styles + arc)
                                                              RecenterButtonWrapper (fly to NYC_CENTER)

  handleSelectZone(id)       ◄─── ZonesPanel / AnomaliesPanel / DatesPanel
    → fromZoneId=id, toZoneId=null  (single zone highlight)

  handleSelectTrip(from, to) ◄─── TripsPanel
    → fromZoneId=from, toZoneId=to
      if from ≠ to: green zone + red zone + dashed yellow bezier arc
      if from = to: single yellow highlight
```

---

## Map Behaviour

- **GeoJSON**: Loaded once from `/api/geojson` (MinIO bucket `processed`, key `taxi/taxi_zones_geo/<latest>/taxi_zones_geo.geojson`).
- **Zone IDs**: GeoJSON feature property `LocationID` (integer 1–263, matches NYC TLC zone IDs).
- **Highlighting**: `EffectsController` (a `useMap()` child) keeps a `layersRef: Map<number, L.Layer>` populated via `onEachFeature`, then applies styles directly via `layer.setStyle()`.
- **Cross-zone arc**: Quadratic Bezier curve (curvature=0.35) with dashed yellow polyline + green/red CircleMarkers. Flies to bounds of both zones.
- **Single zone**: Flies to zone bounds at max zoom 15.
- **Recenter button**: Top-right Leaflet control, flies to `[40.7128, -74.006]` zoom 11.

---

## Database Schema (PostgreSQL 17)

```sql
-- 263 rows: one per NYC taxi zone
zones (
    id           INTEGER PRIMARY KEY,   -- LocationID 1–263
    name         VARCHAR(255),
    borough      VARCHAR(100),          -- Manhattan / Queens / Brooklyn / Bronx / Staten Island / EWR
    service_zone VARCHAR(100),          -- Yellow Zone / Boro Zone / Airports / EWR
    trip_count   INTEGER,               -- pickups from this zone (pre-aggregated)
    avg_fare     NUMERIC(10,2)          -- avg fare for pickups from this zone
)

-- 18,922,250 rows: FHVHV trips Jan 2024
trips (
    id               BIGSERIAL PRIMARY KEY,
    vendor           VARCHAR(100),           -- Uber / Lyft / Juno / Via
    pickup_datetime  TIMESTAMP NOT NULL,
    dropoff_datetime TIMESTAMP NOT NULL,
    pickup_zone_id   INTEGER REFERENCES zones(id),
    dropoff_zone_id  INTEGER REFERENCES zones(id),
    passenger_count  INTEGER DEFAULT 1,      -- not in FHVHV; always 1
    trip_distance    NUMERIC(10,3),          -- from trip_miles
    fare_amount      NUMERIC(10,2),          -- from base_passenger_fare
    tip_amount       NUMERIC(10,2),          -- from tips
    total_amount     NUMERIC(10,2),          -- sum of all fee components
    payment_type     VARCHAR(50) DEFAULT 'Unknown'  -- not in FHVHV
)
-- Indexes: pickup_zone_id, dropoff_zone_id, pickup_datetime, vendor

-- 31 rows: one per day in Jan 2024
daily_stats (
    date          DATE PRIMARY KEY,
    year          INTEGER,
    month         INTEGER,
    month_name    VARCHAR(20),
    day_of_week   VARCHAR(20),
    trip_count    INTEGER,
    avg_fare      NUMERIC(10,2),
    total_revenue NUMERIC(15,2)
)

-- 928 rows: statistically detected anomalies
anomalies (
    id                   VARCHAR(20) PRIMARY KEY,   -- A-0001, A-0002, ...
    type                 VARCHAR(50),               -- surge / dropout / fare_spike / fraud / weather
    severity             VARCHAR(20),               -- critical / high / medium / low
    zone_id              INTEGER REFERENCES zones(id),
    zone_name            VARCHAR(255),
    borough              VARCHAR(100),
    description          TEXT,
    detected_at          TIMESTAMP,
    trip_count_deviation NUMERIC(10,3),
    fare_deviation       NUMERIC(10,3)
)
```

---

## API Endpoints & Query Params

All endpoints return `PaginatedResponse<T>` (see Types section). Real SQL queries — no placeholder data.

### `GET /api/trips`
Queries `trips` JOIN `zones` (twice, for pickup and dropoff names/boroughs).

| param | type | description |
|---|---|---|
| page | int | default 1 |
| per_page | int | default 20, max 100 |
| search | string | matches `pz.name`, `dz.name`, `t.id::text` (ILIKE) |
| vendor | string | `Uber` / `Lyft` / `Juno` / `Via` |
| from_zone_id | int | filter by pickup `LocationID` |
| to_zone_id | int | filter by dropoff `LocationID` |
| sort | string | `date_desc`\|`date_asc`\|`fare_high`\|`fare_low`\|`dist_high`\|`dist_low` |

### `GET /api/zones`
Queries `zones` table directly (trip_count and avg_fare are pre-aggregated on load).

| param | type | description |
|---|---|---|
| search | string | zone name ILIKE |
| borough | string | exact match: `Manhattan`\|`Queens`\|`Brooklyn`\|`Bronx`\|`Staten Island`\|`EWR` |
| sort | string | `name_asc`\|`name_desc`\|`trips_high`\|`trips_low`\|`fare_high`\|`fare_low` |

### `GET /api/dates`
Queries `daily_stats` table. Data covers January 2024 only (31 rows).

| param | type | description |
|---|---|---|
| search | string | date string / month name / day of week (ILIKE) |
| year | int | `2024` |
| month | int | `1` |
| sort | string | `date_desc`\|`date_asc`\|`trips_high`\|`trips_low`\|`revenue_high`\|`fare_high` |

### `GET /api/anomalies`
Queries `anomalies` table. 928 statistically-detected anomalies.

| param | type | description |
|---|---|---|
| search | string | description / zone_name / id (ILIKE) |
| type | string | `surge`\|`dropout`\|`fare_spike`\|`fraud`\|`weather` |
| severity | string | `critical`\|`high`\|`medium`\|`low` |
| sort | string | `date_desc`\|`date_asc`\|`severity_high`\|`severity_low` |

### `GET /api/geojson`
Unchanged — fetches GeoJSON directly from MinIO. No DB involved.

---

## Types (`app/types/index.ts`)

```typescript
SidebarItem = "trips" | "zones" | "dates" | "anomalies"

PaginatedResponse<T> { page, per_page, next_page, prev_page, last_page, total_pages, total_count, data: T[], metadata }

Trip      { id, vendor, pickup_datetime, dropoff_datetime, pickup_zone_id, pickup_zone, pickup_borough,
            dropoff_zone_id, dropoff_zone, dropoff_borough, passenger_count, trip_distance,
            fare_amount, tip_amount, total_amount, payment_type }

Zone      { id, name, borough, service_zone, trip_count, avg_fare }

DateEntry { date, year, month, month_name, day_of_week, trip_count, avg_fare, total_revenue }

Anomaly   { id, type: AnomalyType, severity: AnomalySeverity, zone_id, zone_name, borough,
            description, detected_at, trip_count_deviation, fare_deviation }
```

---

## Infrastructure / Docker

`docker-compose.yml` at project root. All services on same Docker network.

| Service | Container | Port(s) | Notes |
|---|---|---|---|
| Spark | `deepfeat-spark` | — | Apache Spark 3.5.0 + boto3 + hadoop-aws JARs |
| MinIO | `deepfeat-minio` | 9000 (API), 9001 (Console) | S3-compatible object store |
| PostgreSQL | `deepfeat-postgres` | 5432 | postgres:17, data in `postgres_data` volume |
| pgAdmin | `deepfeat-pgadmin` | 5050 | `http://localhost:5050`, login: admin@admin.com / admin |

**pgAdmin → Postgres connection** (inside Docker network):
- Host: `postgres` (Docker service name, NOT `localhost`)
- Port: `5432`, DB: `db`, User: `user`, Password: `password123`

**Environment files:**
- `.env` — used by Docker Compose (MinIO + Spark + Postgres credentials)
- `web-app/.env.local` — used by Next.js (`MINIO_*` + `DATABASE_URL`)

---

## Data Facts

| Table | Row count | Notes |
|---|---|---|
| zones | 263 | All NYC TLC taxi zones |
| trips | ~18,922,250 | FHVHV Jan 2024, ~741K rows skipped (invalid zone IDs) |
| daily_stats | 31 | Jan 1–31 2024 |
| anomalies | 928 | Statistically detected (z-score, surge/dropout/fare_spike/fraud/weather) |

**Source dataset**: NYC TLC FHVHV trip data for January 2024 (`fhvhv_tripdata_2024-01.parquet`, ~472 MB).
FHVHV = For-Hire Vehicle High Volume (Uber `HV0003`, Lyft `HV0005`, Juno `HV0002`, Via `HV0004`).

---

## Running the Stack

```bash
# 1. Start all Docker services
docker compose up -d

# 2. Load data into PostgreSQL (first time only, ~35 min total)
cd data-pipeline
python load/run_all.py

# 3. Start the web app
cd web-app
npm run dev   # → http://localhost:3000

# 4. pgAdmin (optional)
# → http://localhost:5050  (admin@admin.com / admin)
# Connect to host: postgres, port: 5432, db: db, user: user, pw: password123
```

---

## Next Steps / TODO

- [ ] Add time-range date picker to Trips panel (data is Jan 2024 only, but UI could filter by day)
- [ ] Aggregate stats / dashboard view (revenue heatmap by zone, hourly distribution)
- [ ] Add marker clustering for individual trip origin/destination points
- [ ] Consider `leaflet-polylinedecorator` for arrowheads on trip arcs
- [ ] Vendor filter in Trips panel currently expects exact vendor string — consider a dropdown populated from DB
- [ ] The `dates` API `year` filter param docs still say 2022/2023 — update UI to show 2024
