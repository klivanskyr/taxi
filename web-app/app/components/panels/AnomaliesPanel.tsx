"use client";

import { useState, useEffect, useCallback } from "react";
import type { Anomaly, AnomalyType, AnomalySeverity, PaginatedResponse } from "@/app/types";

interface AnomaliesPanelProps {
  onSelectZone: (zoneId: number) => void;
}

const SORT_OPTIONS = [
  { value: "date_desc",     label: "Date (newest)" },
  { value: "date_asc",      label: "Date (oldest)" },
  { value: "severity_high", label: "Severity (high→low)" },
  { value: "severity_low",  label: "Severity (low→high)" },
];

const TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: "",           label: "All types" },
  { value: "surge",      label: "Surge" },
  { value: "dropout",    label: "Dropout" },
  { value: "fare_spike", label: "Fare spike" },
  { value: "fraud",      label: "Fraud" },
  { value: "weather",    label: "Weather" },
];

const SEVERITY_OPTIONS: { value: string; label: string }[] = [
  { value: "",         label: "All severities" },
  { value: "critical", label: "Critical" },
  { value: "high",     label: "High" },
  { value: "medium",   label: "Medium" },
  { value: "low",      label: "Low" },
];

const SEVERITY_STYLES: Record<AnomalySeverity, string> = {
  critical: "bg-red-500/20 text-red-400 border border-red-500/30",
  high:     "bg-orange-500/20 text-orange-400 border border-orange-500/30",
  medium:   "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30",
  low:      "bg-blue-500/20 text-blue-400 border border-blue-500/30",
};

const TYPE_STYLES: Record<AnomalyType, string> = {
  surge:      "text-orange-400",
  dropout:    "text-blue-400",
  fare_spike: "text-red-400",
  fraud:      "text-purple-400",
  weather:    "text-cyan-400",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

export default function AnomaliesPanel({ onSelectZone }: AnomaliesPanelProps) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [sort, setSort] = useState("date_desc");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PaginatedResponse<Anomaly> | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => { setPage(1); }, [debouncedSearch, typeFilter, severityFilter, sort]);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      per_page: "20",
      sort,
      ...(debouncedSearch && { search: debouncedSearch }),
      ...(typeFilter && { type: typeFilter }),
      ...(severityFilter && { severity: severityFilter }),
    });
    fetch(`/api/anomalies?${params}`)
      .then((r) => r.json())
      .then((d) => { setResult(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [page, debouncedSearch, typeFilter, severityFilter, sort]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function handleItemClick(anomaly: Anomaly) {
    setSelectedId(anomaly.id);
    onSelectZone(anomaly.zone_id);
  }

  return (
    <div className="flex flex-col h-full">
      {/* Search & Filters */}
      <div className="px-3 pt-3 pb-2 space-y-2 flex-shrink-0 border-b border-zinc-800">
        <div className="relative">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input
            type="text"
            placeholder="Search zone, description…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-100 placeholder:text-zinc-500 rounded-md pl-8 pr-3 py-1.5 text-xs"
          />
        </div>

        <div className="flex gap-1.5">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="flex-1 bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-300 rounded-md px-2 py-1.5 text-xs appearance-none cursor-pointer"
          >
            {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="flex-1 bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-300 rounded-md px-2 py-1.5 text-xs appearance-none cursor-pointer"
          >
            {SEVERITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-zinc-500 text-xs flex-shrink-0">Sort by</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="flex-1 bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-300 rounded-md px-2 py-1.5 text-xs appearance-none cursor-pointer"
          >
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        {result && (
          <p className="text-zinc-500 text-xs">
            {result.total_count.toLocaleString()} anomalies
          </p>
        )}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5 custom-scrollbar">
        {loading && (
          <div className="flex items-center justify-center py-8">
            <span className="text-zinc-500 text-xs">Loading…</span>
          </div>
        )}
        {!loading && result?.data.length === 0 && (
          <div className="flex items-center justify-center py-8">
            <span className="text-zinc-500 text-xs">No anomalies found</span>
          </div>
        )}
        {!loading && result?.data.map((anomaly) => (
          <button
            key={anomaly.id}
            onClick={() => handleItemClick(anomaly)}
            className={[
              "w-full text-left rounded-md border p-2.5 transition-colors duration-100 cursor-pointer",
              selectedId === anomaly.id
                ? "bg-yellow-400/10 border-yellow-400/30"
                : "bg-zinc-800/60 border-zinc-700/50 hover:bg-zinc-700/60 hover:border-zinc-600",
            ].join(" ")}
          >
            {/* Header row */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${SEVERITY_STYLES[anomaly.severity]}`}>
                {anomaly.severity}
              </span>
              <span className={`text-xs font-medium ${TYPE_STYLES[anomaly.type]}`}>
                {anomaly.type.replace("_", " ")}
              </span>
              <span className="text-zinc-600 text-xs ml-auto font-mono">{anomaly.id}</span>
            </div>

            {/* Zone */}
            <div className="mt-1.5 text-xs text-zinc-300 font-medium truncate">
              {anomaly.zone_name}
              <span className="text-zinc-500 font-normal"> · {anomaly.borough}</span>
            </div>

            {/* Description */}
            <p className="mt-1 text-xs text-zinc-400 line-clamp-2 leading-relaxed">
              {anomaly.description}
            </p>

            {/* Stats */}
            <div className="flex items-center gap-3 mt-1.5 text-xs text-zinc-500">
              <span>
                trip dev{" "}
                <span className={anomaly.trip_count_deviation < 0.5 ? "text-red-400" : anomaly.trip_count_deviation > 1.5 ? "text-orange-400" : "text-zinc-300"}>
                  ×{anomaly.trip_count_deviation.toFixed(1)}
                </span>
              </span>
              <span>
                fare dev{" "}
                <span className={anomaly.fare_deviation > 2 ? "text-orange-400" : "text-zinc-300"}>
                  ×{anomaly.fare_deviation.toFixed(1)}
                </span>
              </span>
            </div>

            <div className="mt-1 text-xs text-zinc-600">{formatDate(anomaly.detected_at)}</div>
          </button>
        ))}
      </div>

      {/* Pagination */}
      {result && result.total_pages > 1 && (
        <div className="flex-shrink-0 px-3 py-2 border-t border-zinc-800 flex items-center justify-between">
          <button
            disabled={!result.prev_page}
            onClick={() => setPage(result.prev_page!)}
            className="text-xs text-zinc-400 hover:text-zinc-200 disabled:text-zinc-700 disabled:cursor-not-allowed cursor-pointer"
          >
            ← Prev
          </button>
          <span className="text-xs text-zinc-500">
            {result.page} / {result.total_pages}
          </span>
          <button
            disabled={!result.next_page}
            onClick={() => setPage(result.next_page!)}
            className="text-xs text-zinc-400 hover:text-zinc-200 disabled:text-zinc-700 disabled:cursor-not-allowed cursor-pointer"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
