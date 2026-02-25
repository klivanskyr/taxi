"use client";

import type { SidebarItem } from "@/app/types";

interface LeftSidebarProps {
  activeItem: SidebarItem | null;
  onItemClick: (item: SidebarItem) => void;
}

const NAV_ITEMS: { id: SidebarItem; label: string; icon: React.ReactNode }[] = [
  {
    id: "trips",
    label: "Trips",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
        <path d="M5 17H3v-5l2-5h14l2 5v5h-2" />
        <circle cx="7.5" cy="17.5" r="1.5" />
        <circle cx="16.5" cy="17.5" r="1.5" />
        <path d="M5 12h14" />
      </svg>
    ),
  },
  {
    id: "zones",
    label: "Zones",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
        <polygon points="3,7 9,3 15,7 21,3 21,17 15,21 9,17 3,21" />
        <line x1="9" y1="3" x2="9" y2="17" />
        <line x1="15" y1="7" x2="15" y2="21" />
      </svg>
    ),
  },
  {
    id: "dates",
    label: "Dates",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
  {
    id: "anomalies",
    label: "Anomalies",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    ),
  },
];

export default function LeftSidebar({ activeItem, onItemClick }: LeftSidebarProps) {
  return (
    <aside className="flex flex-col w-16 flex-shrink-0 h-full bg-zinc-950 border-r border-zinc-800 z-10">
      {/* Logo mark */}
      <div className="flex items-center justify-center h-14 border-b border-zinc-800 flex-shrink-0">
        <span className="text-yellow-400 font-bold text-lg tracking-tighter">NYC</span>
      </div>

      {/* Nav items */}
      <nav className="flex flex-col gap-1 p-2 flex-1">
        {NAV_ITEMS.map(({ id, label, icon }) => {
          const isActive = activeItem === id;
          return (
            <button
              key={id}
              onClick={() => onItemClick(id)}
              title={label}
              className={[
                "group relative flex flex-col items-center justify-center gap-1 rounded-md w-full py-3 text-xs font-medium transition-all duration-150 cursor-pointer",
                isActive
                  ? "bg-zinc-800 text-yellow-400"
                  : "text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900",
              ].join(" ")}
            >
              {/* Active indicator bar */}
              {isActive && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 bg-yellow-400 rounded-r-full" />
              )}
              {icon}
              <span className="leading-none">{label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
