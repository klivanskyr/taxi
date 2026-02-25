"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import LeftSidebar from "./components/LeftSidebar";
import SubSidebar from "./components/SubSidebar";
import type { SidebarItem } from "./types";

const MapComponent = dynamic(() => import("./components/MapComponent"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-black">
      <p className="text-zinc-400 text-sm tracking-wide">Loading map…</p>
    </div>
  ),
});

export default function Home() {
  const [activeItem, setActiveItem] = useState<SidebarItem | null>(null);
  const [fromZoneId, setFromZoneId] = useState<number | null>(null);
  const [toZoneId,   setToZoneId  ] = useState<number | null>(null);

  function handleSidebarItemClick(item: SidebarItem) {
    setActiveItem((prev) => (prev === item ? null : item));
  }

  // Single-zone selection (zones / anomalies / dates)
  function handleSelectZone(zoneId: number) {
    setFromZoneId(zoneId);
    setToZoneId(null);
  }

  // Cross-zone selection (trips) — draws an arc when from ≠ to
  function handleSelectTrip(from: number, to: number) {
    setFromZoneId(from);
    setToZoneId(to);
  }

  return (
    <main className="h-screen w-screen overflow-hidden flex">
      <LeftSidebar activeItem={activeItem} onItemClick={handleSidebarItemClick} />
      <SubSidebar
        activeItem={activeItem}
        onClose={() => setActiveItem(null)}
        onSelectZone={handleSelectZone}
        onSelectTrip={handleSelectTrip}
      />
      <div className="flex-1 relative overflow-hidden">
        <MapComponent fromZoneId={fromZoneId} toZoneId={toZoneId} />
      </div>
    </main>
  );
}
