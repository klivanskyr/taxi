import { NextResponse } from "next/server";
import type { Zone, PaginatedResponse } from "@/app/types";
import pool from "@/lib/db";

const SORT_MAP: Record<string, string> = {
  name_asc:   "name ASC",
  name_desc:  "name DESC",
  trips_high: "trip_count DESC",
  trips_low:  "trip_count ASC",
  fare_high:  "avg_fare DESC",
  fare_low:   "avg_fare ASC",
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page    = Math.max(1, parseInt(searchParams.get("page")     ?? "1"));
  const perPage = Math.min(100, Math.max(1, parseInt(searchParams.get("per_page") ?? "20")));
  const search  = searchParams.get("search")  ?? "";
  const borough = searchParams.get("borough") ?? "";
  const sort    = searchParams.get("sort")    ?? "name_asc";

  const orderBy = SORT_MAP[sort] ?? SORT_MAP.name_asc;

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (search) {
    params.push(`%${search}%`);
    conditions.push(`name ILIKE $${params.length}`);
  }
  if (borough) {
    params.push(borough);
    conditions.push(`borough = $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  // Count
  const countResult = await pool.query(
    `SELECT COUNT(*) AS total FROM zones ${where}`,
    params,
  );
  const totalCount = parseInt(countResult.rows[0].total);
  const totalPages = Math.max(1, Math.ceil(totalCount / perPage));
  const clampedPage = Math.min(page, totalPages);
  const clampedOffset = (clampedPage - 1) * perPage;

  // Data
  const dataParams = [...params, perPage, clampedOffset];
  const dataResult = await pool.query<{
    id: number; name: string; borough: string; service_zone: string;
    trip_count: number; avg_fare: string;
  }>(
    `SELECT id, name, borough, service_zone, trip_count, avg_fare
     FROM zones
     ${where}
     ORDER BY ${orderBy}
     LIMIT $${dataParams.length - 1}
     OFFSET $${dataParams.length}`,
    dataParams,
  );

  const data: Zone[] = dataResult.rows.map((r) => ({
    id:           r.id,
    name:         r.name,
    borough:      r.borough,
    service_zone: r.service_zone,
    trip_count:   r.trip_count,
    avg_fare:     parseFloat(r.avg_fare),
  }));

  const response: PaginatedResponse<Zone> = {
    page:        clampedPage,
    per_page:    perPage,
    next_page:   clampedPage < totalPages ? clampedPage + 1 : null,
    prev_page:   clampedPage > 1         ? clampedPage - 1 : null,
    last_page:   totalPages,
    total_pages: totalPages,
    total_count: totalCount,
    data,
    metadata: {
      filters_applied: { search, borough },
      sort_by: sort,
      generated_at: new Date().toISOString(),
    },
  };

  return NextResponse.json(response);
}
