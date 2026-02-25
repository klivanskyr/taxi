import { NextResponse } from "next/server";
import type { Trip, PaginatedResponse } from "@/app/types";
import pool from "@/lib/db";

const SORT_MAP: Record<string, string> = {
  date_desc: "t.pickup_datetime DESC",
  date_asc:  "t.pickup_datetime ASC",
  fare_high: "t.fare_amount DESC",
  fare_low:  "t.fare_amount ASC",
  dist_high: "t.trip_distance DESC",
  dist_low:  "t.trip_distance ASC",
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page       = Math.max(1, parseInt(searchParams.get("page")     ?? "1"));
  const perPage    = Math.min(100, Math.max(1, parseInt(searchParams.get("per_page") ?? "20")));
  const search     = searchParams.get("search")       ?? "";
  const vendor     = searchParams.get("vendor")       ?? "";
  const fromZoneId = searchParams.get("from_zone_id") ? parseInt(searchParams.get("from_zone_id")!) : null;
  const toZoneId   = searchParams.get("to_zone_id")   ? parseInt(searchParams.get("to_zone_id")!)   : null;
  const sort       = searchParams.get("sort")         ?? "date_desc";

  const orderBy = SORT_MAP[sort] ?? SORT_MAP.date_desc;
  const offset  = (page - 1) * perPage;

  // Build WHERE clause
  const conditions: string[] = [];
  const params: (string | number | null)[] = [];

  if (vendor) {
    params.push(vendor);
    conditions.push(`t.vendor = $${params.length}`);
  }
  if (fromZoneId !== null) {
    params.push(fromZoneId);
    conditions.push(`t.pickup_zone_id = $${params.length}`);
  }
  if (toZoneId !== null) {
    params.push(toZoneId);
    conditions.push(`t.dropoff_zone_id = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const p = params.length;
    conditions.push(`(pz.name ILIKE $${p} OR dz.name ILIKE $${p} OR t.id::text ILIKE $${p})`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const baseQuery = `
    FROM trips t
    JOIN zones pz ON pz.id = t.pickup_zone_id
    JOIN zones dz ON dz.id = t.dropoff_zone_id
    ${where}
  `;

  // Count query
  const countParams = [...params];
  const countResult = await pool.query(
    `SELECT COUNT(*) AS total ${baseQuery}`,
    countParams,
  );
  const totalCount = parseInt(countResult.rows[0].total);
  const totalPages = Math.max(1, Math.ceil(totalCount / perPage));
  const clampedPage = Math.min(page, totalPages);
  const clampedOffset = (clampedPage - 1) * perPage;

  // Data query
  const dataParams = [...params, perPage, clampedOffset];
  const dataResult = await pool.query<{
    id: string; vendor: string;
    pickup_datetime: Date; dropoff_datetime: Date;
    pickup_zone_id: number; pickup_zone: string; pickup_borough: string;
    dropoff_zone_id: number; dropoff_zone: string; dropoff_borough: string;
    passenger_count: number; trip_distance: string;
    fare_amount: string; tip_amount: string; total_amount: string;
    payment_type: string;
  }>(
    `SELECT
       t.id::text,
       t.vendor,
       t.pickup_datetime,
       t.dropoff_datetime,
       t.pickup_zone_id,
       pz.name    AS pickup_zone,
       pz.borough AS pickup_borough,
       t.dropoff_zone_id,
       dz.name    AS dropoff_zone,
       dz.borough AS dropoff_borough,
       t.passenger_count,
       t.trip_distance,
       t.fare_amount,
       t.tip_amount,
       t.total_amount,
       t.payment_type
     ${baseQuery}
     ORDER BY ${orderBy}
     LIMIT $${dataParams.length - 1}
     OFFSET $${dataParams.length}`,
    dataParams,
  );

  const data: Trip[] = dataResult.rows.map((r) => ({
    id:              r.id,
    vendor:          r.vendor,
    pickup_datetime:  r.pickup_datetime instanceof Date
                        ? r.pickup_datetime.toISOString()
                        : String(r.pickup_datetime),
    dropoff_datetime: r.dropoff_datetime instanceof Date
                        ? r.dropoff_datetime.toISOString()
                        : String(r.dropoff_datetime),
    pickup_zone_id:  r.pickup_zone_id,
    pickup_zone:     r.pickup_zone,
    pickup_borough:  r.pickup_borough,
    dropoff_zone_id: r.dropoff_zone_id,
    dropoff_zone:    r.dropoff_zone,
    dropoff_borough: r.dropoff_borough,
    passenger_count: r.passenger_count,
    trip_distance:   parseFloat(r.trip_distance),
    fare_amount:     parseFloat(r.fare_amount),
    tip_amount:      parseFloat(r.tip_amount),
    total_amount:    parseFloat(r.total_amount),
    payment_type:    r.payment_type,
  }));

  const response: PaginatedResponse<Trip> = {
    page:        clampedPage,
    per_page:    perPage,
    next_page:   clampedPage < totalPages ? clampedPage + 1 : null,
    prev_page:   clampedPage > 1         ? clampedPage - 1 : null,
    last_page:   totalPages,
    total_pages: totalPages,
    total_count: totalCount,
    data,
    metadata: {
      filters_applied: { search, vendor, from_zone_id: fromZoneId, to_zone_id: toZoneId },
      sort_by: sort,
      generated_at: new Date().toISOString(),
    },
  };

  return NextResponse.json(response);
}
