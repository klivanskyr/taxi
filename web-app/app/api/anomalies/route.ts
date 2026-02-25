import { NextResponse } from "next/server";
import type { Anomaly, AnomalyType, AnomalySeverity, PaginatedResponse } from "@/app/types";
import pool from "@/lib/db";

const SEVERITY_SORT = `
  CASE severity
    WHEN 'critical' THEN 4
    WHEN 'high'     THEN 3
    WHEN 'medium'   THEN 2
    ELSE 1
  END
`;

const SORT_MAP: Record<string, string> = {
  date_desc:     "detected_at DESC",
  date_asc:      "detected_at ASC",
  severity_high: `${SEVERITY_SORT} DESC, detected_at DESC`,
  severity_low:  `${SEVERITY_SORT} ASC,  detected_at DESC`,
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page           = Math.max(1, parseInt(searchParams.get("page")     ?? "1"));
  const perPage        = Math.min(100, Math.max(1, parseInt(searchParams.get("per_page") ?? "20")));
  const search         = searchParams.get("search")   ?? "";
  const typeFilter     = searchParams.get("type")     ?? "";
  const severityFilter = searchParams.get("severity") ?? "";
  const sort           = searchParams.get("sort")     ?? "date_desc";

  const orderBy = SORT_MAP[sort] ?? SORT_MAP.date_desc;

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (search) {
    params.push(`%${search}%`);
    const p = params.length;
    conditions.push(
      `(description ILIKE $${p} OR zone_name ILIKE $${p} OR id ILIKE $${p})`,
    );
  }
  if (typeFilter) {
    params.push(typeFilter);
    conditions.push(`type = $${params.length}`);
  }
  if (severityFilter) {
    params.push(severityFilter);
    conditions.push(`severity = $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  // Count
  const countResult = await pool.query(
    `SELECT COUNT(*) AS total FROM anomalies ${where}`,
    params,
  );
  const totalCount = parseInt(countResult.rows[0].total);
  const totalPages = Math.max(1, Math.ceil(totalCount / perPage));
  const clampedPage = Math.min(page, totalPages);
  const clampedOffset = (clampedPage - 1) * perPage;

  // Data
  const dataParams = [...params, perPage, clampedOffset];
  const dataResult = await pool.query<{
    id: string; type: string; severity: string;
    zone_id: number | null; zone_name: string; borough: string;
    description: string; detected_at: Date;
    trip_count_deviation: string; fare_deviation: string;
  }>(
    `SELECT id, type, severity, zone_id, zone_name, borough,
            description, detected_at,
            trip_count_deviation, fare_deviation
     FROM anomalies
     ${where}
     ORDER BY ${orderBy}
     LIMIT $${dataParams.length - 1}
     OFFSET $${dataParams.length}`,
    dataParams,
  );

  const data: Anomaly[] = dataResult.rows.map((r) => ({
    id:                   r.id,
    type:                 r.type as AnomalyType,
    severity:             r.severity as AnomalySeverity,
    zone_id:              r.zone_id ?? 0,
    zone_name:            r.zone_name,
    borough:              r.borough,
    description:          r.description,
    detected_at:          r.detected_at instanceof Date
                            ? r.detected_at.toISOString()
                            : String(r.detected_at),
    trip_count_deviation: parseFloat(r.trip_count_deviation),
    fare_deviation:       parseFloat(r.fare_deviation),
  }));

  const response: PaginatedResponse<Anomaly> = {
    page:        clampedPage,
    per_page:    perPage,
    next_page:   clampedPage < totalPages ? clampedPage + 1 : null,
    prev_page:   clampedPage > 1         ? clampedPage - 1 : null,
    last_page:   totalPages,
    total_pages: totalPages,
    total_count: totalCount,
    data,
    metadata: {
      filters_applied: { search, type: typeFilter, severity: severityFilter },
      sort_by: sort,
      generated_at: new Date().toISOString(),
    },
  };

  return NextResponse.json(response);
}
