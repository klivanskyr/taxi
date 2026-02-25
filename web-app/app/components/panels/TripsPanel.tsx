"use client";

import { useState, useEffect, useCallback } from "react";
import type { Trip, Zone, PaginatedResponse } from "@/app/types";

interface TripsPanelProps {
  onSelectTrip: (fromZoneId: number, toZoneId: number) => void;
}

const SORT_OPTIONS = [
  { value: "date_desc",  label: "Date (newest)" },
  { value: "date_asc",   label: "Date (oldest)" },
  { value: "fare_high",  label: "Fare (high→low)" },
  { value: "fare_low",   label: "Fare (low→high)" },
  { value: "dist_high",  label: "Distance (long→short)" },
  { value: "dist_low",   label: "Distance (short→long)" },
];

const VENDOR_OPTIONS = [
  { value: "",      label: "All vendors" },
  { value: "Uber",  label: "Uber" },
  { value: "Lyft",  label: "Lyft" },
  { value: "Juno",  label: "Juno" },
  { value: "Via",   label: "Via" },
];

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

export default function TripsPanel({ onSelectTrip }: TripsPanelProps) {
  const [search, setSearch]               = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [vendor, setVendor]               = useState("");
  const [fromZoneId, setFromZoneId]       = useState("");
  const [toZoneId, setToZoneId]           = useState("");
  const [sort, setSort]                   = useState("date_desc");
  const [page, setPage]                   = useState(1);
  const [result, setResult]               = useState<PaginatedResponse<Trip> | null>(null);
  const [loading, setLoading]             = useState(false);
  const [selectedId, setSelectedId]       = useState<string | null>(null);
  const [zoneOptions, setZoneOptions]     = useState<Zone[]>([]);

  // Load zone options once for the from/to selects
  useEffect(() => {
    fetch("/api/zones?per_page=100&sort=name_asc")
      .then((r) => r.json())
      .then((d) => setZoneOptions(d.data ?? []))
      .catch(() => {});
  }, []);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  // Reset page on filter/sort change
  useEffect(() => { setPage(1); }, [debouncedSearch, vendor, fromZoneId, toZoneId, sort]);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      per_page: "20",
      sort,
      ...(debouncedSearch && { search: debouncedSearch }),
      ...(vendor       && { vendor }),
      ...(fromZoneId   && { from_zone_id: fromZoneId }),
      ...(toZoneId     && { to_zone_id:   toZoneId }),
    });
    fetch(`/api/trips?${params}`)
      .then((r) => r.json())
      .then((d) => { setResult(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [page, debouncedSearch, vendor, fromZoneId, toZoneId, sort]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function handleItemClick(trip: Trip) {
    setSelectedId(trip.id);
    onSelectTrip(trip.pickup_zone_id, trip.dropoff_zone_id);
  }

  const isCrossZone = (trip: Trip) => trip.pickup_zone_id !== trip.dropoff_zone_id;

  return (
    <div className="flex flex-col h-full">
      {/* Search & Filters */}
      <div className="px-3 pt-3 pb-2 space-y-2 flex-shrink-0 border-b border-zinc-800">

        {/* Search */}
        <div className="relative">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input
            type="text"
            placeholder="Search trip ID or zone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-100 placeholder:text-zinc-500 rounded-md pl-8 pr-3 py-1.5 text-xs"
          />
        </div>

        {/* From zone */}
        <div className="space-y-1">
          <label className="flex items-center gap-1.5 text-xs text-zinc-500">
            <span className="inline-block w-2 h-2 rounded-full bg-green-400 flex-shrink-0" />
            From zone (pickup)
          </label>
          <select
            value={fromZoneId}
            onChange={(e) => setFromZoneId(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-300 rounded-md px-2 py-1.5 text-xs appearance-none cursor-pointer"
          >
            <option value="">Any pickup zone</option>
            {zoneOptions.map((z) => (
              <option key={z.id} value={String(z.id)}>
                {z.name} ({z.borough})
              </option>
            ))}
          </select>
        </div>

        {/* To zone */}
        <div className="space-y-1">
          <label className="flex items-center gap-1.5 text-xs text-zinc-500">
            <span className="inline-block w-2 h-2 rounded-full bg-red-400 flex-shrink-0" />
            To zone (dropoff)
          </label>
          <select
            value={toZoneId}
            onChange={(e) => setToZoneId(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-300 rounded-md px-2 py-1.5 text-xs appearance-none cursor-pointer"
          >
            <option value="">Any dropoff zone</option>
            {zoneOptions.map((z) => (
              <option key={z.id} value={String(z.id)}>
                {z.name} ({z.borough})
              </option>
            ))}
          </select>
        </div>

        {/* Vendor + Sort */}
        <div className="flex gap-1.5">
          <select
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
            className="flex-1 bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-300 rounded-md px-2 py-1.5 text-xs appearance-none cursor-pointer"
          >
            {VENDOR_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="flex-1 bg-zinc-800 border border-zinc-700 focus:border-zinc-500 focus:outline-none text-zinc-300 rounded-md px-2 py-1.5 text-xs appearance-none cursor-pointer"
          >
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        {/* Count */}
        {result && (
          <p className="text-zinc-500 text-xs">
            {result.total_count.toLocaleString()} trips
            {(fromZoneId || toZoneId) && (
              <span className="text-zinc-600"> · cross-zone arc drawn on click</span>
            )}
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
            <span className="text-zinc-500 text-xs">No trips found</span>
          </div>
        )}
        {!loading && result?.data.map((trip) => {
          const cross = isCrossZone(trip);
          return (
            <button
              key={trip.id}
              onClick={() => handleItemClick(trip)}
              className={[
                "w-full text-left rounded-md border p-2.5 transition-colors duration-100 cursor-pointer",
                selectedId === trip.id
                  ? "bg-yellow-400/10 border-yellow-400/30"
                  : "bg-zinc-800/60 border-zinc-700/50 hover:bg-zinc-700/60 hover:border-zinc-600",
              ].join(" ")}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-yellow-400 text-xs font-mono font-medium">{trip.id}</span>
                <div className="flex items-center gap-1.5">
                  {cross && (
                    <span className="text-[10px] bg-blue-500/20 text-blue-400 border border-blue-500/30 px-1.5 py-0.5 rounded font-medium">
                      cross-zone
                    </span>
                  )}
                  <span className="text-zinc-500 text-xs">{trip.vendor}</span>
                </div>
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center gap-1 text-xs text-zinc-300">
                  <span className="inline-block w-2 h-2 rounded-full bg-green-400 flex-shrink-0" />
                  <span className="truncate">{trip.pickup_zone}</span>
                  <span className="text-zinc-600 flex-shrink-0">·</span>
                  <span className="text-zinc-500 flex-shrink-0">{trip.pickup_borough}</span>
                </div>
                <div className="flex items-center gap-1 text-xs text-zinc-300">
                  <span className="inline-block w-2 h-2 rounded-full bg-red-400 flex-shrink-0" />
                  <span className="truncate">{trip.dropoff_zone}</span>
                  <span className="text-zinc-600 flex-shrink-0">·</span>
                  <span className="text-zinc-500 flex-shrink-0">{trip.dropoff_borough}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 mt-1.5 text-xs text-zinc-500">
                <span className="text-zinc-300 font-medium">${trip.total_amount.toFixed(2)}</span>
                <span>{trip.trip_distance} mi</span>
                <span>{trip.passenger_count} pax</span>
              </div>
              <div className="mt-1 text-xs text-zinc-600">{formatDate(trip.pickup_datetime)}</div>
            </button>
          );
        })}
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
