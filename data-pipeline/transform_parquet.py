from spark_setup import spark, DATA_PATH

from datetime import datetime, timezone
import json
import os
import boto3

df = spark.read.parquet(DATA_PATH)

# lowercase all column names
lowercase_columns = [c.lower() for c in df.columns]
df2 = df.toDF(*lowercase_columns)

version = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H%M%SZ")

dataset_name = "fhvhv_tripdata_clean"
out_prefix = f"s3a://processed/taxi/{dataset_name}/v={version}"

# create the bucket before spark writes if not there
s3 = boto3.client(
    "s3",
    endpoint_url=os.environ["MINIO_ENDPOINT"],
    aws_access_key_id=os.environ["MINIO_ROOT_USER"],
    aws_secret_access_key=os.environ["MINIO_ROOT_PASSWORD"],
)
bucket = "processed"
try:
    s3.create_bucket(Bucket=bucket)
except s3.exceptions.BucketAlreadyOwnedByYou:
    pass

# uses the spark connection to write the the s3
df2.write.mode("errorifexists").parquet(out_prefix)

print(f"Processed parquet uploaded to {out_prefix}")

# need to use boto3 to write the manifest since its not through spark
manifest = {
    "dataset": dataset_name,
    "version": version,
    "source": DATA_PATH,
    "output": out_prefix,
    "transformations": [
        "lowercase all column names"
    ],
    "row_count": df2.count(),
    "columns": df2.columns,
    "created_at_utc": version,
}

# Write manifest locally then upload
tmp_manifest_path = f"/tmp/{dataset_name}_{version}_MANIFEST.json"
with open(tmp_manifest_path, "w") as f:
    json.dump(manifest, f, indent=2)

manifest_key = f"taxi/{dataset_name}/v={version}/_MANIFEST.json"

with open(tmp_manifest_path, "rb") as f:
    s3.put_object(Bucket=bucket, Key=manifest_key, Body=f)

os.remove(tmp_manifest_path)

print(f"Manifest uploaded to s3://{bucket}/{manifest_key}")