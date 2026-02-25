# Dockerfile to build apache spark with access to aws 
# s3a:// because containers dont have internet access to download

FROM apache/spark:3.5.0

USER root

# boto3 needed for connecting to s3 bucket
RUN pip3 install --no-cache-dir boto3

RUN curl -fsSL https://repo1.maven.org/maven2/org/apache/hadoop/hadoop-aws/3.3.4/hadoop-aws-3.3.4.jar \
        -o /opt/spark/jars/hadoop-aws-3.3.4.jar && \
    curl -fsSL https://repo1.maven.org/maven2/com/amazonaws/aws-java-sdk-bundle/1.12.262/aws-java-sdk-bundle-1.12.262.jar \
        -o /opt/spark/jars/aws-java-sdk-bundle-1.12.262.jar

USER spark
