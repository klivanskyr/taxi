from pyspark.sql import SparkSession, functions as F

DATA_PATH = "s3a://raw/taxi/fhvhv_tripdata_2024-01.parquet"

spark = (
    SparkSession.builder
        .master("local[*]")
        .appName("taxi-analysis")
        .config("spark.driver.memory", "4g")

        # S3 and MinIO Configuration
        .config("spark.hadoop.fs.s3a.endpoint", "http://minio:9000")
        .config("spark.hadoop.fs.s3a.access.key", "minio")
        .config("spark.hadoop.fs.s3a.secret.key", "minio123")
        .config("spark.hadoop.fs.s3a.path.style.access", "true")
        .config("spark.hadoop.fs.s3a.impl", "org.apache.hadoop.fs.s3a.S3AFileSystem")
        .config("spark.hadoop.fs.s3a.connection.ssl.enabled", "false")

        .getOrCreate()
)

spark.sparkContext.setLogLevel("WARN")