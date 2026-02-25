"use client";

import { useState, useEffect, useCallback } from "react";
import type { Zone, PaginatedResponse } from "@/app/types";

interface ZonesPanelProps {
  onSelectZone: (zoneId: number) => void;
}

const SORT_OPTIONS = [
  { value: "name_asc",   label: "Name (A→Z)" },
  { value: "name_desc",  label: "Name (Z→A)" },
  { value: "trips_high", label: "Trips (high→low)" },
  { value: "trips_low",  label: "Trips (low→high)" },
  { value: "fare_high",  label: "Avg fare (high→low)" },
  { value: "fare_low",   label: "Avg fare (low→high)" },
];

const BOROUGH_OPTIONS = [
  { value: "",             label: "All boroughs" },
  { value: "Manhattan",    label: "Manhattan" },
  { value: "Queens",       label: "Queens" },
  { value: "Brooklyn",     label: "Brooklyn" },
  { value: "Bronx",        label: "Bronx" },
  { value: "Staten Island", label: "Staten Island" },
  { value: "EWR",          label: "EWR" },
];

const BOROUGH_COLORS: Record<string, string> = {
  Manhattan:    "bg-blue-500/20 text-blue-400",
  Queens:       "bg-purple-500/20 text-purple-400",
  Brooklyn:     "bg-green-500/20 text-green-400",
  Bronx:        "bg-orange-500/20 text-orange-400",
  "Staten Island": "bg-pink-500/20 text-pink-400",
  EWR:          "bg-zinc-500/20 text-zinc-400",
};

export default function ZonesPanel({ onSelectZone }: ZonesPanelProps) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [borough, setBorough] = useState("");
  const [sort, setSort] = useState("name_asc");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PaginatedResponse<Zone> | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => { setPage(1); }, [debouncedSearch, borough, sort]);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      per_page: "20",
      sort,
      ...(debouncedSearch && { search: debouncedSearch }),
      ...(borough && { borough }),
    });
    fetch(`/api/zones?${params}`)
      .then((r) => r.json())
      .then((d) => { setResult(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [page, debouncedSearch, borough, sort]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function handleItemClick(zone: Zone) {
    setSelectedId(zone.id);
    onSelectZone(zone.id);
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
            placeholder="Search zone name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-100 placeholder:text-zinc-500 rounded-md pl-8 pr-3 py-1.5 text-xs"
          />
        </div>

        <select
          value={borough}
          onChange={(e) => setBorough(e.target.value)}
          className="w-full bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-300 rounded-md px-2 py-1.5 text-xs appearance-none cursor-pointer"
        >
          {BOROUGH_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>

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
            {result.total_count.toLocaleString()} zones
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
            <span className="text-zinc-500 text-xs">No zones found</span>
          </div>
        )}
        {!loading && result?.data.map((zone) => (
          <button
            key={zone.id}
            onClick={() => handleItemClick(zone)}
            className={[
              "w-full text-left rounded-md border p-2.5 transition-colors duration-100 cursor-pointer",
              selectedId === zone.id
                ? "bg-yellow-400/10 border-yellow-400/30"
                : "bg-zinc-800/60 border-zinc-700/50 hover:bg-zinc-700/60 hover:border-zinc-600",
            ].join(" ")}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <div className="text-zinc-100 text-xs font-medium truncate">{zone.name}</div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className={`text-xs px-1.5 py-0.5 rounded text-[10px] font-medium ${BOROUGH_COLORS[zone.borough] ?? "bg-zinc-700 text-zinc-300"}`}>
                    {zone.borough}
                  </span>
                  <span className="text-zinc-600 text-xs">{zone.service_zone}</span>
                </div>
              </div>
              <span className="text-yellow-400 text-xs font-mono flex-shrink-0">#{zone.id}</span>
            </div>
            <div className="flex items-center gap-3 mt-2 text-xs text-zinc-500">
              <span><span className="text-zinc-300">{zone.trip_count.toLocaleString()}</span> trips</span>
              <span>avg <span className="text-zinc-300">${zone.avg_fare.toFixed(2)}</span></span>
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
