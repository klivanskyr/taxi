"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, GeoJSON, useMap } from "react-leaflet";
import type { Layer, PathOptions } from "leaflet";
import type { Feature, GeoJsonObject } from "geojson";
import "leaflet/dist/leaflet.css";

const NYC_CENTER: [number, number] = [40.7128, -74.006];
const DEFAULT_ZOOM = 11;

const zoneStyle: PathOptions = {
  color: "#facc15",
  weight: 1.5,
  fillColor: "#facc15",
  fillOpacity: 0.15,
};

const hoverStyle: PathOptions = {
  color: "#fde68a",
  weight: 2,
  fillOpacity: 0.35,
};

const fromStyle: PathOptions = {
  color: "#4ade80",
  weight: 2.5,
  fillColor: "#4ade80",
  fillOpacity: 0.35,
};

const toStyle: PathOptions = {
  color: "#f87171",
  weight: 2.5,
  fillColor: "#f87171",
  fillOpacity: 0.35,
};

const selectedStyle: PathOptions = {
  color: "#facc15",
  weight: 2.5,
  fillColor: "#facc15",
  fillOpacity: 0.45,
};

// ─── Quadratic Bezier arc ────────────────────────────────────────────────────

function computeArc(from: L.LatLng, to: L.LatLng, numPoints = 48): L.LatLng[] {
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;
  // Control point: perpendicular offset at midpoint (curves northward for west→east trips)
  const curvature = 0.35;
  const ctrlLat = (from.lat + to.lat) / 2 - dLng * curvature;
  const ctrlLng = (from.lng + to.lng) / 2 + dLat * curvature;
  return Array.from({ length: numPoints + 1 }, (_, i) => {
    const t = i / numPoints;
    const u = 1 - t;
    return L.latLng(
      u * u * from.lat + 2 * u * t * ctrlLat + t * t * to.lat,
      u * u * from.lng + 2 * u * t * ctrlLng + t * t * to.lng,
    );
  });
}

// ─── Recenter button ─────────────────────────────────────────────────────────

function RecenterButton() {
  const map = useMap();
  return (
    <button
      onClick={() => map.flyTo(NYC_CENTER, DEFAULT_ZOOM, { duration: 0.7 })}
      title="Reset view"
      className="absolute top-4 right-4 z-[1000] bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-zinc-100 rounded-md p-2 shadow-lg transition-colors duration-150 cursor-pointer"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
        <path d="m4.93 4.93 2.83 2.83M16.24 16.24l2.83 2.83M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
      </svg>
    </button>
  );
}

// ─── Effects controller (highlighting + arc) ─────────────────────────────────

interface EffectsControllerProps {
  fromZoneId: number | null;
  toZoneId: number | null;
  layersRef: React.RefObject<Map<number, any>>;
}

function EffectsController({ fromZoneId, toZoneId, layersRef }: EffectsControllerProps) {
  const map = useMap();
  const arcLineRef    = useRef<L.Polyline | null>(null);
  const fromMarkerRef = useRef<L.CircleMarker | null>(null);
  const toMarkerRef   = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    // Tear down previous overlays
    arcLineRef.current?.remove();
    fromMarkerRef.current?.remove();
    toMarkerRef.current?.remove();
    arcLineRef.current = fromMarkerRef.current = toMarkerRef.current = null;

    // Reset all zone styles
    layersRef.current?.forEach((layer) => layer.setStyle(zoneStyle));

    if (!fromZoneId) return;

    const fromLayer = layersRef.current?.get(fromZoneId);
    const toLayer   = toZoneId ? layersRef.current?.get(toZoneId) : null;
    const crossZone = toZoneId !== null && toZoneId !== fromZoneId;

    // Highlight zones
    if (fromLayer) {
      fromLayer.setStyle(crossZone ? fromStyle : selectedStyle);
      fromLayer.bringToFront();
    }
    if (crossZone && toLayer) {
      toLayer.setStyle(toStyle);
      toLayer.bringToFront();
    }

    if (crossZone && fromLayer && toLayer) {
      // Draw arc
      const fromCenter = (fromLayer as any).getBounds().getCenter() as L.LatLng;
      const toCenter   = (toLayer   as any).getBounds().getCenter() as L.LatLng;
      const arcPoints  = computeArc(fromCenter, toCenter);

      arcLineRef.current = L.polyline(arcPoints, {
        color: "#facc15",
        weight: 2,
        opacity: 0.85,
        dashArray: "6 5",
      }).addTo(map);

      // Endpoint markers
      fromMarkerRef.current = L.circleMarker(fromCenter, {
        radius: 7,
        fillColor: "#4ade80",
        color: "#14532d",
        fillOpacity: 1,
        weight: 1.5,
      }).bindTooltip("Pickup", { permanent: false }).addTo(map);

      toMarkerRef.current = L.circleMarker(toCenter, {
        radius: 7,
        fillColor: "#f87171",
        color: "#7f1d1d",
        fillOpacity: 1,
        weight: 1.5,
      }).bindTooltip("Dropoff", { permanent: false }).addTo(map);

      // Fly to contain both zones
      const bounds = L.latLngBounds([fromCenter, toCenter]);
      map.flyToBounds(bounds, { padding: [90, 90], maxZoom: 14, duration: 0.7 });
    } else if (fromLayer) {
      try {
        map.flyToBounds((fromLayer as any).getBounds(), {
          padding: [80, 80], maxZoom: 15, duration: 0.7,
        });
      } catch { /* layer has no bounds */ }
    }

    return () => {
      arcLineRef.current?.remove();
      fromMarkerRef.current?.remove();
      toMarkerRef.current?.remove();
    };
  }, [fromZoneId, toZoneId, map, layersRef]);

  return null;
}

// ─── Main MapComponent ────────────────────────────────────────────────────────

interface MapComponentProps {
  fromZoneId?: number | null;
  toZoneId?:   number | null;
}

export default function MapComponent({ fromZoneId = null, toZoneId = null }: MapComponentProps) {
  const [geoData, setGeoData] = useState<GeoJsonObject | null>(null);
  const [error,   setError  ] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const layersRef = useRef<Map<number, any>>(new Map());

  // Keep a ref to the latest IDs so event handlers always see current values
  const fromZoneIdRef = useRef<number | null>(null);
  const toZoneIdRef   = useRef<number | null>(null);
  useEffect(() => { fromZoneIdRef.current = fromZoneId; }, [fromZoneId]);
  useEffect(() => { toZoneIdRef.current   = toZoneId;   }, [toZoneId]);

  useEffect(() => {
    fetch("/api/geojson")
      .then((res) => {
        if (!res.ok) throw new Error(`API error ${res.status}`);
        return res.json() as Promise<GeoJsonObject>;
      })
      .then((data) => { setGeoData(data); setLoading(false); })
      .catch((e: Error) => { setError(e.message); setLoading(false); });
  }, []);

  const onEachFeature = useCallback((feature: Feature, layer: Layer) => {
    const props      = feature.properties as Record<string, unknown> | null;
    const locationId = props?.LocationID as number | undefined;
    const zone       = props?.zone ?? props?.Zone ?? props?.name ?? "Unknown zone";
    const borough    = props?.borough ?? props?.Borough ?? "";
    const label      = borough
      ? `${zone}<br/><span style="opacity:0.7">${borough}</span>`
      : String(zone);

    (layer as any).bindTooltip(label, { sticky: true, className: "zone-tooltip" });

    if (locationId !== undefined) {
      layersRef.current.set(locationId, layer);
    }

    layer.on({
      mouseover(e: any) {
        e.target.setStyle(hoverStyle);
        e.target.bringToFront();
      },
      mouseout(e: any) {
        const isFrom = locationId !== undefined && fromZoneIdRef.current === locationId;
        const isTo   = locationId !== undefined && toZoneIdRef.current   === locationId;
        const crossZone = fromZoneIdRef.current !== null &&
                          toZoneIdRef.current   !== null &&
                          fromZoneIdRef.current !== toZoneIdRef.current;
        if (isFrom) e.target.setStyle(crossZone ? fromStyle : selectedStyle);
        else if (isTo && crossZone) e.target.setStyle(toStyle);
        else e.target.setStyle(zoneStyle);
      },
    });
  }, []);

  return (
    <div className="relative w-full h-full">
      {loading && (
        <div className="absolute inset-0 z-[1000] flex items-center justify-center bg-black/60">
          <p className="text-white text-sm tracking-wide">Loading taxi zones…</p>
        </div>
      )}
      {error && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-red-800 text-white text-sm px-4 py-2 rounded shadow">
          {error}
        </div>
      )}

      <MapContainer
        center={NYC_CENTER}
        zoom={DEFAULT_ZOOM}
        style={{ width: "100%", height: "100%" }}
      >
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          attribution="Tiles &copy; Esri &mdash; Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, GIS User Community"
          maxZoom={19}
        />
        <TileLayer
          url="https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
          attribution=""
          maxZoom={19}
          opacity={0.7}
        />

        {geoData && (
          <GeoJSON
            key="taxi-zones"
            data={geoData}
            style={() => zoneStyle}
            onEachFeature={onEachFeature}
          />
        )}

        <EffectsController
          fromZoneId={fromZoneId}
          toZoneId={toZoneId}
          layersRef={layersRef}
        />

        {/* Recenter button — rendered inside MapContainer so it has map context */}
        <RecenterButtonWrapper />
      </MapContainer>
    </div>
  );
}

// Wrapper renders the button as a DOM element outside Leaflet's layer tree
// by portaling into a div we place in the map container's corner.
function RecenterButtonWrapper() {
  const map = useMap();
  return (
    <div
      className="leaflet-top leaflet-right"
      style={{ pointerEvents: "auto" }}
    >
      <div className="leaflet-control" style={{ margin: "12px" }}>
        <button
          onClick={() => map.flyTo(NYC_CENTER, DEFAULT_ZOOM, { duration: 0.7 })}
          title="Reset view to NYC"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 36,
            height: 36,
            background: "rgba(24,24,27,0.92)",
            border: "1px solid #3f3f46",
            borderRadius: 6,
            color: "#a1a1aa",
            cursor: "pointer",
            boxShadow: "0 2px 8px rgba(0,0,0,0.5)",
            transition: "background 0.15s, color 0.15s",
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = "rgba(39,39,42,0.98)";
            (e.currentTarget as HTMLButtonElement).style.color = "#f4f4f5";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = "rgba(24,24,27,0.92)";
            (e.currentTarget as HTMLButtonElement).style.color = "#a1a1aa";
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }}>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            <path d="m4.22 4.22 2.12 2.12M17.66 17.66l2.12 2.12M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12" />
          </svg>
        </button>
      </div>
    </div>
  );
}
