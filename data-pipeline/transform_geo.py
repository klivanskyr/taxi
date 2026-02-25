import boto3
import geopandas as gpd
import json
import os
import tempfile
from datetime import datetime, timezone

MINIO_ENDPOINT = os.environ.get("MINIO_ENDPOINT", "http://localhost:9000")
ACCESS_KEY = os.environ.get("MINIO_ROOT_USER", "minio")
SECRET_KEY = os.environ.get("MINIO_ROOT_PASSWORD", "minio123")

RAW_BUCKET = "raw"
PROCESSED_BUCKET = "processed"
PREFIX = "taxi"
SHAPEFILE_STEM = "taxi_zones"
SHAPEFILE_EXTS = [".shp", ".dbf", ".shx", ".prj", ".cpg"]

dataset_name = "taxi_zones_geo"
version = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H%M%SZ")
out_key = f"{PREFIX}/{dataset_name}/v={version}/{dataset_name}.geojson"

s3 = boto3.client(
    "s3",
    endpoint_url=MINIO_ENDPOINT,
    aws_access_key_id=ACCESS_KEY,
    aws_secret_access_key=SECRET_KEY,
)

try:
    s3.create_bucket(Bucket=PROCESSED_BUCKET)
except s3.exceptions.BucketAlreadyOwnedByYou:
    pass

with tempfile.TemporaryDirectory() as tmpdir:
    # Download all shapefile components from raw bucket
    for ext in SHAPEFILE_EXTS:
        key = f"{PREFIX}/{SHAPEFILE_STEM}{ext}"
        local_path = os.path.join(tmpdir, f"{SHAPEFILE_STEM}{ext}")
        s3.download_file(RAW_BUCKET, key, local_path)

    gdf = gpd.read_file(os.path.join(tmpdir, f"{SHAPEFILE_STEM}.shp"))
    gdf = gdf.to_crs(epsg=4326)  # ensure WGS84 for standard GeoJSON

    geojson_str = gdf.to_json()

    s3.put_object(
        Bucket=PROCESSED_BUCKET,
        Key=out_key,
        Body=geojson_str.encode("utf-8"),
        ContentType="application/geo+json",
    )

    print(f"GeoJSON uploaded to s3://{PROCESSED_BUCKET}/{out_key}")

    manifest = {
        "dataset": dataset_name,
        "version": version,
        "source": f"s3://{RAW_BUCKET}/{PREFIX}/{SHAPEFILE_STEM}.shp",
        "output": f"s3://{PROCESSED_BUCKET}/{out_key}",
        "transformations": [
            "converted shapefile to GeoJSON",
            "reprojected to WGS84 (EPSG:4326)",
        ],
        "feature_count": len(gdf),
        "columns": list(gdf.columns),
        "created_at_utc": version,
    }

    manifest_key = f"{PREFIX}/{dataset_name}/v={version}/_MANIFEST.json"
    s3.put_object(
        Bucket=PROCESSED_BUCKET,
        Key=manifest_key,
        Body=json.dumps(manifest, indent=2).encode("utf-8"),
    )

    print(f"Manifest uploaded to s3://{PROCESSED_BUCKET}/{manifest_key}")
