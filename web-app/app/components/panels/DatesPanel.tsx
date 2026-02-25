"use client";

import { useState, useEffect, useCallback } from "react";
import type { DateEntry, PaginatedResponse } from "@/app/types";

interface DatesPanelProps {
  onSelectZone: (zoneId: number) => void;
}

const SORT_OPTIONS = [
  { value: "date_desc",     label: "Date (newest)" },
  { value: "date_asc",      label: "Date (oldest)" },
  { value: "trips_high",    label: "Trips (high→low)" },
  { value: "trips_low",     label: "Trips (low→high)" },
  { value: "revenue_high",  label: "Revenue (high→low)" },
  { value: "fare_high",     label: "Avg fare (high→low)" },
];

const YEAR_OPTIONS = [
  { value: "",     label: "All years" },
  { value: "2024", label: "2024" },
];

const MONTH_OPTIONS = [
  { value: "",   label: "All months" },
  { value: "1",  label: "January" },
  { value: "2",  label: "February" },
  { value: "3",  label: "March" },
  { value: "4",  label: "April" },
  { value: "5",  label: "May" },
  { value: "6",  label: "June" },
  { value: "7",  label: "July" },
  { value: "8",  label: "August" },
  { value: "9",  label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

const DOW_COLORS: Record<string, string> = {
  Saturday: "text-blue-400",
  Sunday:   "text-blue-400",
  Monday:   "text-zinc-400",
  Tuesday:  "text-zinc-400",
  Wednesday:"text-zinc-400",
  Thursday: "text-zinc-400",
  Friday:   "text-zinc-400",
};

function formatCurrency(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

export default function DatesPanel({ onSelectZone: _onSelectZone }: DatesPanelProps) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [sort, setSort] = useState("date_desc");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PaginatedResponse<DateEntry> | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => { setPage(1); }, [debouncedSearch, year, month, sort]);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      per_page: "20",
      sort,
      ...(debouncedSearch && { search: debouncedSearch }),
      ...(year && { year }),
      ...(month && { month }),
    });
    fetch(`/api/dates?${params}`)
      .then((r) => r.json())
      .then((d) => { setResult(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [page, debouncedSearch, year, month, sort]);

  useEffect(() => { fetchData(); }, [fetchData]);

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
            placeholder="Search date (e.g. 2024-01…)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-100 placeholder:text-zinc-500 rounded-md pl-8 pr-3 py-1.5 text-xs"
          />
        </div>

        <div className="flex gap-1.5">
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="flex-1 bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-300 rounded-md px-2 py-1.5 text-xs appearance-none cursor-pointer"
          >
            {YEAR_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="flex-1 bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-300 rounded-md px-2 py-1.5 text-xs appearance-none cursor-pointer"
          >
            {MONTH_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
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
            {result.total_count.toLocaleString()} days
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
            <span className="text-zinc-500 text-xs">No dates found</span>
          </div>
        )}
        {!loading && result?.data.map((entry) => (
          <button
            key={entry.date}
            onClick={() => setSelectedDate(entry.date)}
            className={[
              "w-full text-left rounded-md border p-2.5 transition-colors duration-100 cursor-pointer",
              selectedDate === entry.date
                ? "bg-yellow-400/10 border-yellow-400/30"
                : "bg-zinc-800/60 border-zinc-700/50 hover:bg-zinc-700/60 hover:border-zinc-600",
            ].join(" ")}
          >
            <div className="flex items-center justify-between">
              <span className="text-zinc-100 text-xs font-mono">{entry.date}</span>
              <span className={`text-xs font-medium ${DOW_COLORS[entry.day_of_week] ?? "text-zinc-400"}`}>
                {entry.day_of_week.slice(0, 3)}
              </span>
            </div>
            <div className="text-zinc-500 text-xs mt-0.5">{entry.month_name} {entry.year}</div>
            <div className="flex items-center gap-3 mt-1.5 text-xs">
              <span className="text-zinc-300">{entry.trip_count.toLocaleString()} trips</span>
              <span className="text-zinc-500">avg <span className="text-zinc-300">${entry.avg_fare.toFixed(2)}</span></span>
              <span className="text-zinc-500">{formatCurrency(entry.total_revenue)}</span>
            </div>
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
