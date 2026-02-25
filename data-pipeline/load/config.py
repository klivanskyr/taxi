"""Shared connection helpers for MinIO and PostgreSQL."""
import os
import boto3
import psycopg2

MINIO_ENDPOINT = os.environ.get("MINIO_ENDPOINT",       "http://localhost:9000")
MINIO_USER     = os.environ.get("MINIO_ROOT_USER",      "minio")
MINIO_PASSWORD = os.environ.get("MINIO_ROOT_PASSWORD",  "minio123")

RAW_BUCKET       = "raw"
PROCESSED_BUCKET = "processed"

PG_HOST = os.environ.get("PG_HOST",          "localhost")
PG_PORT = int(os.environ.get("PG_PORT",      "5432"))
PG_DB   = os.environ.get("POSTGRES_DB",      "db")
PG_USER = os.environ.get("POSTGRES_USER",    "user")
PG_PASS = os.environ.get("POSTGRES_PASSWORD","password123")


def s3_client():
    return boto3.client(
        "s3",
        endpoint_url=MINIO_ENDPOINT,
        aws_access_key_id=MINIO_USER,
        aws_secret_access_key=MINIO_PASSWORD,
    )


def pg_conn():
    return psycopg2.connect(
        host=PG_HOST,
        port=PG_PORT,
        dbname=PG_DB,
        user=PG_USER,
        password=PG_PASS,
    )
