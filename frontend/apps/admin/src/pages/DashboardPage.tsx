import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { incidentsApi, techniciansApi } from "@smartcity/api-client";
import { Spinner, StatusBadge, PriorityBadge } from "@smartcity/ui";
import CityMap, { CATEGORY_COLORS, incidentRef } from "../components/CityMap";

export default function DashboardPage() {
  const { data: incidents, isLoading: l1 } = useQuery({
    queryKey: ["incidents"],
    queryFn: () => incidentsApi.getAll({ limit: 200 }),
    refetchInterval: 30_000, // refresh toutes les 30 secondes
  });
  const { data: technicians, isLoading: l2 } = useQuery({
    queryKey: ["technicians"],
    queryFn: () => techniciansApi.getAll({ limit: 200 }),
    refetchInterval: 30_000,
  });

  if (l1 || l2) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const total = incidents?.length ?? 0;
  const inProgress = incidents?.filter((i) =>
    ["SCORED", "DISPATCHED", "ACCEPTED", "verified", "assigned", "in_progress"].includes(i.status)
  ).length ?? 0;
  const resolved = incidents?.filter((i) => ["RESOLVED", "resolved", "closed"].includes(i.status)).length ?? 0;
  const critical = incidents?.filter((i) => i.priority === "critical" || i.priority === "high").length ?? 0;

  const byCategory = Object.entries(
    (incidents ?? []).reduce<Record<string, number>>((acc, i) => {
      acc[i.category] = (acc[i.category] ?? 0) + 1;
      return acc;
    }, {})
  ).map(([name, value]) => ({ name, value, color: CATEGORY_COLORS[name] ?? "#64748b" }));

  const recent = (incidents ?? []).slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: "Incidents totaux", value: total, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "En cours", value: inProgress, color: "text-amber-600", bg: "bg-amber-50" },
          { label: "Résolus", value: resolved, color: "text-emerald-600", bg: "bg-emerald-50" },
          { label: "Critiques", value: critical, color: "text-rose-600", bg: "bg-rose-50" },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <p className={`text-3xl font-bold ${s.color}`}>{s.value}</p>
            <p className="mt-1 text-sm text-slate-500">{s.label}</p>
            <div className={`mt-3 h-1.5 rounded-full ${s.bg}`} />
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Répartition par type</h2>
          {byCategory.length === 0 ? (
            <p className="text-sm text-slate-400">Pas encore de données.</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={byCategory} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80}>
                    {byCategory.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Incidents par zone</h2>
            <span className="text-xs text-slate-400">Actualisation auto 30s</span>
          </div>
          <div className="h-72 rounded-xl overflow-hidden">
            <CityMap incidents={incidents} height="100%" />
          </div>
          <p className="mt-2 text-xs text-slate-400">{technicians?.length ?? 0} techniciens suivis · {incidents?.filter(i => i.latitude != null).length ?? 0} incidents géolocalisés</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Incidents récents</h2>
          <Link to="/incidents" className="text-sm text-blue-600 hover:underline">Voir tout</Link>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-2 text-left font-medium">ID</th>
              <th className="px-4 py-2 text-left font-medium">Type</th>
              <th className="px-4 py-2 text-left font-medium">Priorité</th>
              <th className="px-4 py-2 text-left font-medium">Statut</th>
              <th className="px-4 py-2 text-left font-medium">Localisation</th>
              <th className="px-4 py-2 text-left font-medium">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {recent.map((i) => (
              <tr key={i.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link to={`/incidents/${i.id}`} className="font-mono text-xs text-blue-600">
                    {incidentRef(i.id)}
                  </Link>
                </td>
                <td className="px-4 py-3">{i.category}</td>
                <td className="px-4 py-3"><PriorityBadge priority={i.priority} /></td>
                <td className="px-4 py-3"><StatusBadge status={i.status} /></td>
                <td className="px-4 py-3 text-slate-500 max-w-[180px] truncate">{i.address ?? "—"}</td>
                <td className="px-4 py-3 text-slate-500">{new Date(i.created_at).toLocaleDateString("fr-FR")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
