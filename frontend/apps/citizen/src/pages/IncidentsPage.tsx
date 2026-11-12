import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { incidentsApi } from "@smartcity/api-client";
import { StatusBadge, PriorityBadge, Spinner } from "@smartcity/ui";
import { incidentRef } from "../components/CityMap";
import type { Incident } from "@smartcity/types";

type Tab = "all" | "open" | "inprogress" | "resolved";

const TABS: { id: Tab; label: string }[] = [
  { id: "all",        label: "Tous" },
  { id: "open",       label: "Ouverts" },
  { id: "inprogress", label: "En cours" },
  { id: "resolved",   label: "Résolus" },
];

function filterByTab(incidents: Incident[], tab: Tab): Incident[] {
  switch (tab) {
    case "open":       return incidents.filter((i) => ["CREATED", "SCORED", "DISPATCHED"].includes(i.status));
    case "inprogress": return incidents.filter((i) => i.status === "ACCEPTED");
    case "resolved":   return incidents.filter((i) => i.status === "RESOLVED");
    default:           return incidents;
  }
}

export default function IncidentsPage() {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as Tab) ?? "all";
  const [tab, setTab] = useState<Tab>(initialTab);

  const { data: incidents, isLoading, error } = useQuery({
    queryKey: ["incidents"],
    queryFn: () => incidentsApi.getAll(),
  });

  const filtered = filterByTab(incidents ?? [], tab);

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }
  if (error) return <p className="text-red-600">Erreur lors du chargement des incidents.</p>;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Mes signalements</h1>
        <Link
          to="/incidents/new"
          className="px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-colors"
        >
          + Nouveau
        </Link>
      </div>

      {/* Onglets */}
      <div className="flex gap-2 flex-wrap">
        {TABS.map((t) => {
          const count = filterByTab(incidents ?? [], t.id).length;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === t.id
                  ? "bg-blue-600 text-white"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {t.label}
              <span className={`ml-2 text-xs ${tab === t.id ? "text-blue-100" : "text-slate-400"}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Liste */}
      {filtered.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center text-slate-500">
          {tab === "all"
            ? "Aucun incident signalé pour l'instant."
            : "Aucun incident dans cette catégorie."}
        </div>
      )}

      <div className="space-y-3">
        {filtered.map((incident) => (
          <Link key={incident.id} to={`/incidents/${incident.id}`} className="block">
            <div className="bg-white border border-slate-100 rounded-2xl p-4 shadow-sm hover:shadow-md hover:border-blue-200 transition-all">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono text-slate-400">{incidentRef(incident.id)}</p>
                  <p className="font-semibold text-slate-900 truncate">{incident.title}</p>
                  <p className="mt-0.5 text-sm text-slate-500">{incident.category}</p>
                  {incident.address && (
                    <p className="mt-0.5 text-xs text-slate-400">📍 {incident.address}</p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    {new Date(incident.created_at).toLocaleString("fr-FR", {
                      day: "2-digit", month: "2-digit", year: "numeric",
                      hour: "2-digit", minute: "2-digit",
                    })}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <StatusBadge status={incident.status} />
                  <PriorityBadge priority={incident.priority} />
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
