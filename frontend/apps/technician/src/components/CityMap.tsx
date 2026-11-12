import { useEffect } from "react";
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import type { Incident } from "@smartcity/types";
import { StatusBadge } from "@smartcity/ui";
import "leaflet/dist/leaflet.css";

export const DEFAULT_CENTER: [number, number] = [36.8, 5.0]; // Algérie centre

// ── Technicien marker icon (pin vert) ──────────────────────────────────────
const technicianIcon = L.divIcon({
  className: "",
  html: `
    <div style="
      width: 36px; height: 36px;
      background: #16a34a;
      border: 3px solid #fff;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    ">
      <div style="
        transform: rotate(45deg);
        width: 100%; height: 100%;
        display: flex; align-items: center; justify-content: center;
        font-size: 16px; line-height: 1;
        margin-top: 2px;
      ">🔧</div>
    </div>
  `,
  iconSize: [36, 36],
  iconAnchor: [18, 36],
  popupAnchor: [0, -36],
});

export function categoryColor(category: string) {
  const colors: Record<string, string> = {
    Voirie: "#ef4444",
    "Éclairage public": "#f59e0b",
    Déchets: "#22c55e",
    "Espaces verts": "#16a34a",
    Eau: "#3b82f6",
    Bruit: "#8b5cf6",
    Sécurité: "#f43f5e",
    Autre: "#64748b",
  };
  return colors[category] ?? "#3b82f6";
}

export function incidentRef(id: string) {
  return `INC-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

function Recenter({ center, incidents }: { center: [number, number]; incidents: Incident[] }) {
  const map = useMap();
  useEffect(() => {
    const withCoords = incidents.filter((i) => i.latitude != null && i.longitude != null);
    if (withCoords.length > 0) {
      const lats = withCoords.map((i) => i.latitude!);
      const lngs = withCoords.map((i) => i.longitude!);
      const bounds: [[number, number], [number, number]] = [
        [Math.min(...lats), Math.min(...lngs)],
        [Math.max(...lats), Math.max(...lngs)],
      ];
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    } else {
      map.setView(center);
    }
  }, [incidents.length]);
  return null;
}

interface CityMapProps {
  incidents?: Incident[];
  center?: [number, number];
  zoom?: number;
  height?: string;
  /** Position du technicien connecté */
  technicianPosition?: { lat: number; lng: number; name?: string } | null;
}

export default function CityMap({
  incidents = [],
  center = DEFAULT_CENTER,
  zoom = 13,
  height = "100%",
  technicianPosition,
}: CityMapProps) {
  // Si on a la position du technicien, centrer sur lui
  const mapCenter: [number, number] = technicianPosition
    ? [technicianPosition.lat, technicianPosition.lng]
    : center;

  return (
    <MapContainer
      center={mapCenter}
      zoom={zoom}
      style={{ height, width: "100%" }}
      className="z-0 rounded-xl"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Recenter center={mapCenter} incidents={incidents} />

      {/* ── Marqueur technicien ──────────────────────────────────────── */}
      {technicianPosition && (
        <Marker
          position={[technicianPosition.lat, technicianPosition.lng]}
          icon={technicianIcon}
        >
          <Popup>
            <div className="min-w-[140px] space-y-1">
              <p className="font-semibold text-sm text-gray-900">
                📍 Ma position
              </p>
              {technicianPosition.name && (
                <p className="text-xs text-gray-500">{technicianPosition.name}</p>
              )}
              <p className="text-[11px] text-gray-400 font-mono">
                {technicianPosition.lat.toFixed(5)}, {technicianPosition.lng.toFixed(5)}
              </p>
            </div>
          </Popup>
        </Marker>
      )}

      {/* ── Incidents ────────────────────────────────────────────────── */}
      {incidents
        .filter((i) => i.latitude != null && i.longitude != null)
        .map((incident) => (
          <CircleMarker
            key={incident.id}
            center={[incident.latitude!, incident.longitude!]}
            radius={9}
            pathOptions={{
              color: "#fff",
              weight: 2,
              fillColor: categoryColor(incident.category),
              fillOpacity: 0.95,
            }}
          >
            <Popup>
              <div className="min-w-[160px] space-y-1">
                <p className="text-[11px] font-mono text-gray-400">{incidentRef(incident.id)}</p>
                <p className="font-semibold text-sm text-gray-900">{incident.title}</p>
                <StatusBadge status={incident.status} />
                {incident.address && (
                  <p className="text-xs text-gray-500 mt-1">{incident.address}</p>
                )}
                {incident.photo_url && (
                  <img
                    src={incident.photo_url}
                    alt=""
                    className="mt-1 rounded w-full max-h-24 object-cover"
                  />
                )}
              </div>
            </Popup>
          </CircleMarker>
        ))}
    </MapContainer>
  );
}
