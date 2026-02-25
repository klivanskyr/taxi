"use client";

import type { SidebarItem } from "@/app/types";
import TripsPanel from "./panels/TripsPanel";
import ZonesPanel from "./panels/ZonesPanel";
import DatesPanel from "./panels/DatesPanel";
import AnomaliesPanel from "./panels/AnomaliesPanel";

interface SubSidebarProps {
  activeItem:   SidebarItem | null;
  onClose:      () => void;
  onSelectZone: (zoneId: number) => void;
  onSelectTrip: (fromZoneId: number, toZoneId: number) => void;
}

const TITLES: Record<SidebarItem, string> = {
  trips:     "Trips",
  zones:     "Zones",
  dates:     "Dates",
  anomalies: "Anomalies",
};

export default function SubSidebar({
  activeItem,
  onClose,
  onSelectZone,
  onSelectTrip,
}: SubSidebarProps) {
  return (
    <div
      className={[
        "h-full bg-zinc-900 border-r border-zinc-800 flex flex-col flex-shrink-0 overflow-hidden transition-[width] duration-200",
        activeItem ? "w-80" : "w-0",
      ].join(" ")}
    >
      {activeItem && (
        <>
          {/* Header */}
          <div className="flex items-center justify-between px-3 h-14 border-b border-zinc-800 flex-shrink-0">
            <h2 className="text-zinc-100 text-sm font-semibold tracking-wide">
              {TITLES[activeItem]}
            </h2>
            <button
              onClick={onClose}
              title="Close"
              className="text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer p-1 rounded hover:bg-zinc-800"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="w-4 h-4">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Panel content */}
          <div className="flex-1 overflow-hidden">
            {activeItem === "trips"     && <TripsPanel     onSelectTrip={onSelectTrip} />}
            {activeItem === "zones"     && <ZonesPanel     onSelectZone={onSelectZone} />}
            {activeItem === "dates"     && <DatesPanel     onSelectZone={onSelectZone} />}
            {activeItem === "anomalies" && <AnomaliesPanel onSelectZone={onSelectZone} />}
          </div>
        </>
      )}
    </div>
  );
}
