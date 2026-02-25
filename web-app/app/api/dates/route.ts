import { NextResponse } from "next/server";
import type { DateEntry, PaginatedResponse } from "@/app/types";
import pool from "@/lib/db";

const SORT_MAP: Record<string, string> = {
  date_desc:    "date DESC",
  date_asc:     "date ASC",
  trips_high:   "trip_count DESC",
  trips_low:    "trip_count ASC",
  revenue_high: "total_revenue DESC",
  fare_high:    "avg_fare DESC",
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page        = Math.max(1, parseInt(searchParams.get("page")      ?? "1"));
  const perPage     = Math.min(100, Math.max(1, parseInt(searchParams.get("per_page") ?? "20")));
  const search      = (searchParams.get("search")  ?? "").toLowerCase();
  const yearFilter  = searchParams.get("year")     ?? "";
  const monthFilter = searchParams.get("month")    ?? "";
  const sort        = searchParams.get("sort")     ?? "date_desc";

  const orderBy = SORT_MAP[sort] ?? SORT_MAP.date_desc;

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (search) {
    params.push(`%${search}%`);
    const p = params.length;
    conditions.push(
      `(date::text ILIKE $${p} OR month_name ILIKE $${p} OR day_of_week ILIKE $${p})`,
    );
  }
  if (yearFilter) {
    params.push(parseInt(yearFilter));
    conditions.push(`year = $${params.length}`);
  }
  if (monthFilter) {
    params.push(parseInt(monthFilter));
    conditions.push(`month = $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  // Count
  const countResult = await pool.query(
    `SELECT COUNT(*) AS total FROM daily_stats ${where}`,
    params,
  );
  const totalCount = parseInt(countResult.rows[0].total);
  const totalPages = Math.max(1, Math.ceil(totalCount / perPage));
  const clampedPage = Math.min(page, totalPages);
  const clampedOffset = (clampedPage - 1) * perPage;

  // Data
  const dataParams = [...params, perPage, clampedOffset];
  const dataResult = await pool.query<{
    date: Date; year: number; month: number; month_name: string;
    day_of_week: string; trip_count: number; avg_fare: string; total_revenue: string;
  }>(
    `SELECT date, year, month, month_name, day_of_week,
            trip_count, avg_fare, total_revenue
     FROM daily_stats
     ${where}
     ORDER BY ${orderBy}
     LIMIT $${dataParams.length - 1}
     OFFSET $${dataParams.length}`,
    dataParams,
  );

  const data: DateEntry[] = dataResult.rows.map((r) => {
    const d = r.date instanceof Date ? r.date : new Date(r.date);
    const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    return {
      date:          iso,
      year:          r.year,
      month:         r.month,
      month_name:    r.month_name,
      day_of_week:   r.day_of_week,
      trip_count:    r.trip_count,
      avg_fare:      parseFloat(r.avg_fare),
      total_revenue: parseFloat(r.total_revenue),
    };
  });

  const response: PaginatedResponse<DateEntry> = {
    page:        clampedPage,
    per_page:    perPage,
    next_page:   clampedPage < totalPages ? clampedPage + 1 : null,
    prev_page:   clampedPage > 1         ? clampedPage - 1 : null,
    last_page:   totalPages,
    total_pages: totalPages,
    total_count: totalCount,
    data,
    metadata: {
      filters_applied: { search, year: yearFilter, month: monthFilter },
      sort_by: sort,
      generated_at: new Date().toISOString(),
    },
  };

  return NextResponse.json(response);
}
