import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { incidentsApi, usersApi } from "@smartcity/api-client";
import { PriorityBadge, Spinner, StatusBadge } from "@smartcity/ui";
import type { IncidentStatus } from "@smartcity/types";
import CityMap, { DEFAULT_CENTER, incidentRef } from "../components/CityMap";

export default function IncidentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: incident, isLoading } = useQuery({
    queryKey: ["incidents", id],
    queryFn: () => incidentsApi.getById(id!),
    enabled: !!id,
  });

  const { data: citizen } = useQuery({
    queryKey: ["users", incident?.citizen_id],
    queryFn: () => usersApi.getById(incident!.citizen_id),
    enabled: !!incident?.citizen_id,
  });

  const mutation = useMutation({
    mutationFn: (status: IncidentStatus) => incidentsApi.update(id!, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      toast.success("Statut mis à jour.");
    },
    onError: () => toast.error("Mise à jour impossible."),
  });

  const deleteMutation = useMutation({
    mutationFn: () => incidentsApi.delete(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      toast.success("Incident supprimé.");
      navigate("/incidents");
    },
    onError: () => toast.error("Suppression impossible."),
  });

  if (isLoading) {
    return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;
  }
  if (!incident) return <p className="text-slate-500">Incident introuvable.</p>;

  return (
    <div className="space-y-4">
      <button onClick={() => navigate(-1)} className="text-sm text-slate-500 hover:text-slate-800">
        ← Retour
      </button>

      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-xs font-mono text-slate-400">{incidentRef(incident.id)}</p>
          <h1 className="text-2xl font-bold text-slate-900">{incident.title}</h1>
        </div>
        <div className="flex gap-2 flex-wrap">
          {incident.status === "ACCEPTED" && (
            <button
              onClick={() => mutation.mutate("RESOLVED" as IncidentStatus)}
              disabled={mutation.isPending}
              className="px-3 py-2 text-sm rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold disabled:opacity-50"
            >
              ✅ Résoudre
            </button>
          )}
          {!["RESOLVED", "CANCELLED"].includes(incident.status) && (
            <button
              onClick={() => mutation.mutate("CANCELLED" as IncidentStatus)}
              disabled={mutation.isPending}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              Annuler
            </button>
          )}
          <button
            onClick={() => {
              if (window.confirm("Supprimer définitivement cet incident ?")) {
                deleteMutation.mutate();
              }
            }}
            disabled={deleteMutation.isPending}
            className="px-3 py-2 text-sm rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
          >
            {deleteMutation.isPending ? "…" : "🗑 Supprimer"}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Infos incident */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-3 text-sm">
            <div className="flex gap-2">
              <StatusBadge status={incident.status} />
              <PriorityBadge priority={incident.priority} />
            </div>
            <div>
              <p className="text-xs text-slate-400 uppercase">Catégorie</p>
              <p className="font-medium text-slate-800">{incident.category}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 uppercase">Description</p>
              <p className="text-slate-700 whitespace-pre-line">{incident.description}</p>
            </div>
            {incident.address && (
              <div>
                <p className="text-xs text-slate-400 uppercase">Adresse</p>
                <p className="text-slate-700">📍 {incident.address}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-slate-400 uppercase">Signalé le</p>
              <p className="text-slate-700">
                {new Date(incident.created_at).toLocaleString("fr-FR", {
                  day: "2-digit", month: "2-digit", year: "numeric",
                  hour: "2-digit", minute: "2-digit",
                })}
              </p>
            </div>
            {incident.photo_url && (
              <div>
                <p className="text-xs text-slate-400 uppercase mb-1">Photo</p>
                <img
                  src={incident.photo_url}
                  alt="Incident"
                  className="rounded-xl max-h-56 w-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Citoyen */}
          {citizen && (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-3 text-sm">
              <p className="text-xs font-semibold text-slate-500 uppercase">Signalé par</p>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold shrink-0">
                  {citizen.first_name?.[0]}{citizen.last_name?.[0]}
                </div>
                <div>
                  <p className="font-semibold text-slate-900">
                    {citizen.first_name} {citizen.last_name}
                  </p>
                  <a href={`mailto:${citizen.email}`} className="text-blue-600 hover:underline text-xs">
                    {citizen.email}
                  </a>
                  {citizen.phone && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      <a href={`tel:${citizen.phone}`} className="hover:underline">{citizen.phone}</a>
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Carte */}
        <div className="h-72 rounded-2xl overflow-hidden border border-slate-100 bg-white">
          <CityMap
            incidents={[incident]}
            center={
              incident.latitude != null && incident.longitude != null
                ? [incident.latitude, incident.longitude]
                : DEFAULT_CENTER
            }
            selectedId={incident.id}
            height="100%"
            zoom={15}
          />
        </div>
      </div>
    </div>
  );
}
