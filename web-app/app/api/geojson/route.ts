import { S3Client, ListObjectsV2Command, GetObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";

const s3 = new S3Client({
  endpoint: process.env.MINIO_ENDPOINT ?? "http://localhost:9000",
  region: "us-east-1",
  credentials: {
    accessKeyId: process.env.MINIO_ROOT_USER ?? "minio",
    secretAccessKey: process.env.MINIO_ROOT_PASSWORD ?? "minio123",
  },
  forcePathStyle: true,
});

const BUCKET = "processed";
const PREFIX = "taxi/taxi_zones_geo/";

export async function GET() {
  try {
    // List version folders under the prefix
    const listResult = await s3.send(
      new ListObjectsV2Command({ Bucket: BUCKET, Prefix: PREFIX, Delimiter: "/" })
    );

    const versionFolders = (listResult.CommonPrefixes ?? [])
      .map((p) => p.Prefix!)
      .filter(Boolean)
      .sort();

    if (versionFolders.length === 0) {
      return NextResponse.json({ error: "No GeoJSON data found in MinIO" }, { status: 404 });
    }

    // Latest version sorts last (ISO timestamp strings)
    const latestFolder = versionFolders.at(-1)!;
    const geojsonKey = `${latestFolder}taxi_zones_geo.geojson`;

    const getResult = await s3.send(
      new GetObjectCommand({ Bucket: BUCKET, Key: geojsonKey })
    );

    const body = await getResult.Body?.transformToString();
    if (!body) {
      return NextResponse.json({ error: "Empty GeoJSON body from MinIO" }, { status: 500 });
    }

    return new NextResponse(body, {
      headers: { "Content-Type": "application/geo+json" },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
