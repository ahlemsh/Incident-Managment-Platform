import { useEffect } from "react";
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { Incident } from "@smartcity/types";
import { StatusBadge } from "@smartcity/ui";
import "leaflet/dist/leaflet.css";

export const DEFAULT_CENTER: [number, number] = [36.8, 5.0]; // Algérie centre

export const CATEGORY_COLORS: Record<string, string> = {
  Voirie: "#ef4444",
  "Éclairage public": "#f59e0b",
  Déchets: "#22c55e",
  "Espaces verts": "#16a34a",
  Eau: "#3b82f6",
  Bruit: "#8b5cf6",
  Sécurité: "#f43f5e",
  Autre: "#64748b",
};

export function categoryColor(category: string) {
  return CATEGORY_COLORS[category] ?? "#3b82f6";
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

function ClickCatcher({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

interface CityMapProps {
  incidents?: Incident[];
  center?: [number, number];
  zoom?: number;
  height?: string;
  selectedId?: string;
  pickLocation?: [number, number] | null;
  onMapClick?: (lat: number, lng: number) => void;
  onSelect?: (incident: Incident) => void;
}

export default function CityMap({
  incidents = [],
  center = DEFAULT_CENTER,
  zoom = 13,
  height = "100%",
  selectedId,
  pickLocation,
  onMapClick,
  onSelect,
}: CityMapProps) {
  return (
    <MapContainer
      center={center}
      zoom={zoom}
      style={{ height, width: "100%" }}
      className="z-0 rounded-xl"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Recenter center={center} incidents={incidents} />
      {onMapClick && <ClickCatcher onClick={onMapClick} />}
      {pickLocation && (
        <CircleMarker
          center={pickLocation}
          radius={10}
          pathOptions={{ color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 0.9, weight: 3 }}
        />
      )}
      {incidents
        .filter((i) => i.latitude != null && i.longitude != null)
        .map((incident) => (
          <CircleMarker
            key={incident.id}
            center={[incident.latitude!, incident.longitude!]}
            radius={selectedId === incident.id ? 12 : 8}
            pathOptions={{
              color: "#fff",
              weight: selectedId === incident.id ? 3 : 1,
              fillColor: categoryColor(incident.category),
              fillOpacity: 0.95,
            }}
            eventHandlers={{
              click: () => onSelect?.(incident),
            }}
          >
            <Popup>
              <div className="min-w-[180px] space-y-1">
                <p className="text-[11px] font-mono text-gray-400">{incidentRef(incident.id)}</p>
                <p className="font-semibold text-sm text-gray-900">{incident.title}</p>
                <p className="text-xs text-gray-500">{incident.category}</p>
                <StatusBadge status={incident.status} />
                {incident.address && (
                  <p className="text-xs text-gray-500">{incident.address}</p>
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
