export type SidebarItem = "trips" | "zones" | "dates" | "anomalies";

export interface PaginatedResponse<T> {
  page: number;
  per_page: number;
  next_page: number | null;
  prev_page: number | null;
  last_page: number;
  total_pages: number;
  total_count: number;
  data: T[];
  metadata: {
    filters_applied: Record<string, string | number | null>;
    sort_by: string;
    generated_at: string;
    [key: string]: unknown;
  };
}

export interface Trip {
  id: string;
  vendor: string;
  pickup_datetime: string;
  dropoff_datetime: string;
  pickup_zone_id: number;
  pickup_zone: string;
  pickup_borough: string;
  dropoff_zone_id: number;
  dropoff_zone: string;
  dropoff_borough: string;
  passenger_count: number;
  trip_distance: number;
  fare_amount: number;
  tip_amount: number;
  total_amount: number;
  payment_type: string;
}

export interface Zone {
  id: number;
  name: string;
  borough: string;
  service_zone: string;
  trip_count: number;
  avg_fare: number;
}

export interface DateEntry {
  date: string;
  year: number;
  month: number;
  month_name: string;
  day_of_week: string;
  trip_count: number;
  avg_fare: number;
  total_revenue: number;
}

export type AnomalyType = "surge" | "dropout" | "fare_spike" | "fraud" | "weather";
export type AnomalySeverity = "low" | "medium" | "high" | "critical";

export interface Anomaly {
  id: string;
  type: AnomalyType;
  severity: AnomalySeverity;
  zone_id: number;
  zone_name: string;
  borough: string;
  description: string;
  detected_at: string;
  trip_count_deviation: number;
  fare_deviation: number;
}
