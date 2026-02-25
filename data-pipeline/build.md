docker compose up -d --build
docker exec -it deepfeat-spark /opt/spark/bin/spark-submit /workspace/data-pipeline/print.py
