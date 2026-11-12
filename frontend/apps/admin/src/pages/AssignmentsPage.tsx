import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { assignmentsApi, incidentsApi, usersApi } from "@smartcity/api-client";
import { Badge, Spinner } from "@smartcity/ui";
import type { AssignmentStatus } from "@smartcity/types";

const statusColor: Record<AssignmentStatus, "gray" | "yellow" | "blue" | "green" | "red"> = {
  pending:     "yellow",
  accepted:    "blue",
  in_progress: "blue",
  completed:   "green",
  cancelled:   "red",
  refused:     "red",
};

const statusLabel: Record<AssignmentStatus, string> = {
  pending:     "En attente",
  accepted:    "Acceptée",
  in_progress: "En cours",
  completed:   "Terminée",
  cancelled:   "Annulée",
  refused:     "Refusée",
};

const STATUS_OPTIONS = [
  { value: "",            label: "Tous les statuts" },
  { value: "pending",     label: "En attente" },
  { value: "accepted",    label: "Acceptée" },
  { value: "in_progress", label: "En cours" },
  { value: "completed",   label: "Terminée" },
  { value: "cancelled",   label: "Annulée" },
  { value: "refused",     label: "Refusée" },
];

export default function AssignmentsPage() {
  const [filterStatus, setFilterStatus] = useState("");

  const { data: assignments, isLoading } = useQuery({
    queryKey: ["assignments"],
    queryFn: () => assignmentsApi.getAll({ limit: 500 }),
  });

  const { data: incidents } = useQuery({
    queryKey: ["incidents"],
    queryFn: () => incidentsApi.getAll({ limit: 500 }),
  });

  const { data: users } = useQuery({
    queryKey: ["users"],
    queryFn: () => usersApi.getAll(),
  });

  const incidentById = useMemo(
    () => Object.fromEntries((incidents ?? []).map((i) => [i.id, i])),
    [incidents]
  );

  const userById = useMemo(
    () => Object.fromEntries((users ?? []).map((u) => [u.id, u])),
    [users]
  );

  const filtered = useMemo(() => {
    let list = assignments ?? [];
    if (filterStatus) list = list.filter((a) => a.status === filterStatus);
    return [...list].sort(
      (a, b) => new Date(b.assigned_at).getTime() - new Date(a.assigned_at).getTime()
    );
  }, [assignments, filterStatus]);

  if (isLoading) return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-bold text-slate-900">
          Affectations ({filtered.length}{filtered.length !== (assignments?.length ?? 0) ? ` / ${assignments?.length}` : ""})
        </h1>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Incident</th>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Technicien</th>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Statut</th>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Assigné le ↓</th>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Accepté le</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((a) => {
              const incident = incidentById[a.incident_id];
              const tech = userById[a.technician_id];
              const techName = tech
                ? `${tech.first_name} ${tech.last_name}`
                : a.technician_id.slice(0, 8) + "…";

              return (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link
                      to={`/incidents/${a.incident_id}`}
                      className="text-blue-600 hover:underline font-medium"
                    >
                      {incident?.title ?? a.incident_id.slice(0, 8) + "…"}
                    </Link>
                    {incident?.category && (
                      <p className="text-xs text-slate-400 mt-0.5">{incident.category}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">{techName}</td>
                  <td className="px-4 py-3">
                    <Badge color={statusColor[a.status]}>{statusLabel[a.status]}</Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                    {new Date(a.assigned_at).toLocaleString("fr-FR", {
                      day: "2-digit", month: "2-digit", year: "numeric",
                      hour: "2-digit", minute: "2-digit",
                    })}
                  </td>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                    {a.accepted_at
                      ? new Date(a.accepted_at).toLocaleString("fr-FR", {
                          day: "2-digit", month: "2-digit", year: "numeric",
                          hour: "2-digit", minute: "2-digit",
                        })
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="px-4 py-8 text-center text-slate-500">
            {assignments?.length === 0 ? "Aucune affectation." : "Aucun résultat pour ce filtre."}
          </p>
        )}
      </div>
    </div>
  );
}
