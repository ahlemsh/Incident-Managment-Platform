import { useQuery } from "@tanstack/react-query";
import { assignmentsApi, incidentsApi, techniciansApi } from "@smartcity/api-client";
import { useAuth } from "@smartcity/auth-ui";
import { Spinner } from "@smartcity/ui";
import CityMap from "../components/CityMap";

export default function MapPage() {
  const { user } = useAuth();

  const { data: assignments, isLoading } = useQuery({
    queryKey: ["assignments"],
    queryFn: () => assignmentsApi.getAll({ limit: 200 }),
  });

  const { data: incidents } = useQuery({
    queryKey: ["incidents"],
    queryFn: () => incidentsApi.getAll({ limit: 200 }),
  });

  const { data: profile } = useQuery({
    queryKey: ["technician-me"],
    queryFn: () => techniciansApi.getMe(),
    retry: 1,
  });

  const ids = new Set((assignments ?? []).map((a) => a.incident_id));
  const mine = (incidents ?? []).filter((i) => ids.has(i.id));

  const technicianPosition =
    profile?.latitude != null && profile?.longitude != null
      ? {
          lat: profile.latitude,
          lng: profile.longitude,
          name: user ? `${user.first_name} ${user.last_name}` : "Moi",
        }
      : null;

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">Carte</h1>
        <div className="flex items-center gap-4 text-xs text-gray-500">
          {/* Légende */}
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-green-600 border-2 border-white shadow" />
            <span>Ma position</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-blue-500 border-2 border-white shadow" />
            <span>Incidents</span>
          </div>
        </div>
      </div>

      {/* Bannière si position non disponible */}
      {!technicianPosition && (
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800">
          <span>📍</span>
          <span>
            Votre position n'est pas encore partagée.
            Rendez-vous dans <strong>Mon profil</strong> pour l'activer.
          </span>
        </div>
      )}

      <div className="h-[640px] rounded-2xl overflow-hidden border border-slate-100 bg-white">
        <CityMap
          incidents={mine}
          height="100%"
          technicianPosition={technicianPosition}
          zoom={technicianPosition ? 14 : 13}
        />
      </div>
    </div>
  );
}
