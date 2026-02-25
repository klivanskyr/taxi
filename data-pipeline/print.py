from spark_setup import spark, DATA_PATH

df = spark.read.parquet(DATA_PATH)

print("Rows:", df.count())
print("Columns:", len(df.columns))
df.printSchema()
df.show(5, truncate=False)