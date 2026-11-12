import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { assignmentsApi, incidentsApi } from "@smartcity/api-client";
import { useAuth } from "@smartcity/auth-ui";
import { Badge, Spinner } from "@smartcity/ui";
import type { AssignmentStatus } from "@smartcity/types";
import CityMap, { incidentRef } from "../components/CityMap";

const tabs: { id: "current" | "upcoming" | "done"; label: string }[] = [
  { id: "current", label: "En cours" },
  { id: "upcoming", label: "À venir" },
  { id: "done", label: "Terminées" },
];

function matchTab(status: AssignmentStatus, tab: "current" | "upcoming" | "done") {
  if (tab === "current") return status === "accepted" || status === "in_progress";
  if (tab === "upcoming") return status === "pending";
  return status === "completed" || status === "cancelled";
}

export default function DashboardPage() {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as "current" | "upcoming" | "done") ?? "current";
  const [tab, setTab] = useState<"current" | "upcoming" | "done">(initialTab);
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const { data: assignments, isLoading } = useQuery({
    queryKey: ["assignments", "technician", user?.id],
    queryFn: () => assignmentsApi.getByTechnician(user!.id),
    enabled: !!user?.id,
  });
  const { data: incidents } = useQuery({
    queryKey: ["incidents"],
    queryFn: () => incidentsApi.getAll({ limit: 200 }),
  });

  const incidentById = useMemo(
    () => Object.fromEntries((incidents ?? []).map((i) => [i.id, i])),
    [incidents]
  );

  const filtered = (assignments ?? []).filter((a) => matchTab(a.status, tab));
  const mappedIncidents = filtered
    .map((a) => incidentById[a.incident_id])
    .filter((i): i is NonNullable<typeof i> => Boolean(i));

  const accept = useMutation({
    mutationFn: (id: string) => assignmentsApi.update(id, { status: "accepted" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      toast.success("Mission acceptée.");
    },
    onError: () => toast.error("Impossible d'accepter la mission."),
  });

  const refuse = useMutation({
    mutationFn: (id: string) => assignmentsApi.update(id, { status: "refused" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      toast.success("Mission refusée. Un autre technicien sera contacté.");
    },
    onError: () => toast.error("Impossible de refuser la mission."),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="grid lg:grid-cols-[380px_1fr] gap-4 min-h-[70vh]">
      <section className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100">
          <h1 className="text-lg font-bold text-slate-900">Mes interventions</h1>
        </div>
        <div className="flex border-b border-slate-100">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 py-2.5 text-sm font-medium ${
                tab === t.id ? "text-blue-700 border-b-2 border-blue-600" : "text-slate-400"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 && (
            <p className="p-6 text-sm text-slate-400 text-center">Aucune mission dans cet onglet.</p>
          )}
          {filtered.map((a) => {
            const incident = incidentById[a.incident_id];
            return (
              <Link key={a.id} to={`/assignments/${a.id}`} className="block p-4 hover:bg-slate-50 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-mono text-slate-400">
                      {incident ? incidentRef(incident.id) : a.incident_id.slice(0, 8)}
                    </p>
                    <p className="font-semibold text-slate-900">{incident?.title ?? "Mission"}</p>
                    <p className="text-xs text-slate-500">{incident?.category ?? "—"}</p>
                    {incident?.address && <p className="text-xs text-slate-400 mt-1">📍 {incident.address}</p>}
                  </div>
                  <Badge color={a.status === "pending" ? "yellow" : a.status === "completed" ? "green" : "blue"}>
                    {a.status === "pending" ? "À venir" : a.status === "completed" ? "Terminée" : "En cours"}
                  </Badge>
                </div>
                {a.status === "pending" && (
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={(e) => { e.preventDefault(); accept.mutate(a.id); }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                    >
                      ✅ Accepter
                    </button>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        if (window.confirm("Refuser cette mission ?")) {
                          refuse.mutate(a.id);
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
                    >
                      ❌ Refuser
                    </button>
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      </section>
      <section className="min-h-[420px] rounded-2xl overflow-hidden border border-slate-100 bg-white shadow-sm">
        <CityMap incidents={mappedIncidents} height="100%" />
      </section>
    </div>
  );
}
