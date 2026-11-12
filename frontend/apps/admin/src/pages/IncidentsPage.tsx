import React, { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { incidentsApi } from "@smartcity/api-client";
import { StatusBadge, PriorityBadge, Spinner } from "@smartcity/ui";
import { incidentRef } from "../components/CityMap";
import Pagination from "../components/Pagination";

const PAGE_SIZE = 10;

const STATUS_OPTIONS = [
  { value: "",           label: "Tous les statuts" },
  { value: "CREATED",    label: "En attente" },
  { value: "SCORED",     label: "En attente (évalué)" },
  { value: "DISPATCHED", label: "En attente (assigné)" },
  { value: "ACCEPTED",   label: "En cours" },
  { value: "RESOLVED",   label: "Résolu" },
  { value: "CANCELLED",  label: "Annulé" },
];

export default function IncidentsPage() {
  const queryClient = useQueryClient();
  const [filterStatus, setFilterStatus] = useState("");
  const [search, setSearch]             = useState("");
  const [page, setPage]                 = useState(1);

  const { data: incidents, isLoading } = useQuery({
    queryKey: ["incidents"],
    queryFn: () => incidentsApi.getAll({ limit: 500 }),
  });

  const filtered = useMemo(() => {
    let list = incidents ?? [];
    if (filterStatus) list = list.filter((i) => i.status === filterStatus);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.category.toLowerCase().includes(q) ||
          i.id.toLowerCase().includes(q) ||
          (i.address ?? "").toLowerCase().includes(q)
      );
    }
    return [...list].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [incidents, filterStatus, search]);

  // Reset page when filters change
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage   = Math.min(page, totalPages);
  const paginated  = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function handleFilter(status: string) {
    setFilterStatus(status);
    setPage(1);
  }

  function handleSearch(q: string) {
    setSearch(q);
    setPage(1);
  }

  const deleteMutation = useMutation({
    mutationFn: (id: string) => incidentsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      toast.success("Incident supprimé.");
    },
    onError: () => toast.error("Suppression impossible."),
  });

  function handleDelete(e: React.MouseEvent, id: string) {
    e.preventDefault();
    e.stopPropagation();
    if (window.confirm("Supprimer définitivement cet incident ?")) {
      deleteMutation.mutate(id);
    }
  }

  if (isLoading) return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-bold text-slate-900">
          Incidents ({filtered.length}
          {filtered.length !== (incidents?.length ?? 0) ? ` / ${incidents?.length}` : ""})
        </h1>
        <select
          value={filterStatus}
          onChange={(e) => handleFilter(e.target.value)}
          className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white
            focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {/* Search bar */}
      <div className="relative">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
          fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
        </svg>
        <input
          type="text"
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="Rechercher par titre, catégorie, adresse ou ID…"
          className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm bg-white
            focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400
            placeholder:text-slate-400"
        />
        {search && (
          <button
            onClick={() => handleSearch("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            ✕
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-slate-500">ID</th>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Titre</th>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Catégorie</th>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Statut</th>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Priorité</th>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Date ↓</th>
              <th className="px-4 py-3 text-left font-medium text-slate-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginated.map((i) => (
              <tr key={i.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link to={`/incidents/${i.id}`}
                    className="font-mono text-xs text-blue-600 hover:underline">
                    {incidentRef(i.id)}
                  </Link>
                </td>
                <td className="px-4 py-3 font-medium text-slate-900 max-w-[200px] truncate">
                  <Link to={`/incidents/${i.id}`} className="hover:text-blue-600">{i.title}</Link>
                </td>
                <td className="px-4 py-3 text-slate-600">{i.category}</td>
                <td className="px-4 py-3"><StatusBadge status={i.status} /></td>
                <td className="px-4 py-3"><PriorityBadge priority={i.priority} /></td>
                <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                  {new Date(i.created_at).toLocaleString("fr-FR", {
                    day: "2-digit", month: "2-digit", year: "numeric",
                    hour: "2-digit", minute: "2-digit",
                  })}
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={(e) => handleDelete(e, i.id)}
                    disabled={deleteMutation.isPending}
                    className="px-2 py-1 text-xs rounded-lg bg-red-50 text-red-600
                      hover:bg-red-100 font-medium"
                  >
                    🗑 Supprimer
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filtered.length === 0 ? (
          <p className="px-4 py-8 text-center text-slate-500">
            {incidents?.length === 0 ? "Aucun incident." : "Aucun résultat pour ce filtre."}
          </p>
        ) : (
          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPage={setPage}
          />
        )}
      </div>
    </div>
  );
}
