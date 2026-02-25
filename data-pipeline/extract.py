# Upload /data to minio bucket

import boto3
import os

MINIO_ENDPOINT = "http://localhost:9000"
ACCESS_KEY = "minio"
SECRET_KEY = "minio123"

BUCKET = "raw"
PREFIX = "taxi"
DATA_DIR = "/home/ryan/DeepFeat/code/taxi/data"

s3 = boto3.client(
    "s3",
    endpoint_url=MINIO_ENDPOINT,
    aws_access_key_id=ACCESS_KEY,
    aws_secret_access_key=SECRET_KEY,
)

try:
    s3.create_bucket(Bucket=BUCKET)
except s3.exceptions.BucketAlreadyOwnedByYou:
    pass

for filename in os.listdir(DATA_DIR):
    file_path = os.path.join(DATA_DIR, filename)
    if os.path.isfile(file_path):
        s3.upload_file(file_path, BUCKET, f"{PREFIX}/{filename}")
        print(f"Uploaded {file_path} -> s3://{BUCKET}/{PREFIX}/{filename}")
