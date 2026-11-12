import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { incidentsApi } from "@smartcity/api-client";
import { StatusBadge, PriorityBadge, Spinner } from "@smartcity/ui";
import type { IncidentStatus } from "@smartcity/types";
import CityMap, { DEFAULT_CENTER, incidentRef } from "../components/CityMap";

const CATEGORIES = [
  "Voirie", "Éclairage public", "Déchets",
  "Espaces verts", "Eau", "Bruit", "Sécurité", "Autre",
];

const STEPS: { key: IncidentStatus; label: string }[] = [
  { key: "CREATED",    label: "Signalé" },
  { key: "SCORED",     label: "Évalué" },
  { key: "DISPATCHED", label: "Technicien assigné" },
  { key: "ACCEPTED",   label: "En cours" },
  { key: "RESOLVED",   label: "Résolu" },
];

const ORDER: IncidentStatus[] = [
  "CREATED", "SCORED", "DISPATCHED", "ACCEPTED", "RESOLVED", "CANCELLED",
];

// ── Edit form (inline) ────────────────────────────────────────────────────

function EditForm({
  incident,
  onCancel,
  onSaved,
}: {
  incident: { id: string; title: string; description: string; category: string };
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle]           = useState(incident.title);
  const [description, setDescription] = useState(incident.description);
  const [category, setCategory]     = useState(incident.category);

  const mutation = useMutation({
    mutationFn: () =>
      incidentsApi.update(incident.id, { title, description, category }),
    onSuccess: () => {
      toast.success("Incident mis à jour !");
      onSaved();
    },
    onError: () => toast.error("Erreur lors de la mise à jour."),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      toast.error("Le titre et la description sont requis.");
      return;
    }
    mutation.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-blue-200 shadow-sm p-5 space-y-4">
      <div className="flex items-center justify-between mb-1">
        <h2 className="text-sm font-semibold text-blue-700">✏️ Modifier le signalement</h2>
        <button type="button" onClick={onCancel}
          className="text-xs text-slate-400 hover:text-slate-600">Annuler</button>
      </div>

      {/* Titre */}
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">Titre *</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={255}
          className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm
            focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
        />
      </div>

      {/* Catégorie */}
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">Catégorie *</label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm
            focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 bg-white"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Description */}
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">Description *</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          rows={4}
          className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm
            focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-none"
        />
      </div>

      <div className="flex gap-3">
        <button type="button" onClick={onCancel}
          className="flex-1 py-2.5 border border-slate-300 text-slate-700 rounded-xl text-sm
            font-medium hover:bg-slate-50 transition-colors">
          Annuler
        </button>
        <button type="submit" disabled={mutation.isPending}
          className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300
            text-white rounded-xl text-sm font-semibold transition-colors
            flex items-center justify-center gap-2">
          {mutation.isPending ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Enregistrement…
            </>
          ) : "Enregistrer les modifications"}
        </button>
      </div>
    </form>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────

export default function IncidentDetailPage() {
  const { id }           = useParams<{ id: string }>();
  const navigate         = useNavigate();
  const queryClient      = useQueryClient();
  const [editing, setEditing] = useState(false);

  const { data: incident, isLoading } = useQuery({
    queryKey: ["incidents", id],
    queryFn: () => incidentsApi.getById(id!),
    enabled: !!id,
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

  function handleDelete() {
    if (window.confirm("Supprimer définitivement cet incident ?")) {
      deleteMutation.mutate();
    }
  }

  function handleSaved() {
    queryClient.invalidateQueries({ queryKey: ["incidents", id] });
    queryClient.invalidateQueries({ queryKey: ["incidents"] });
    setEditing(false);
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }
  if (!incident) return <p className="text-gray-500">Incident introuvable.</p>;

  const canEdit   = ["CREATED", "SCORED"].includes(incident.status);
  const canDelete = ["CREATED", "SCORED"].includes(incident.status);
  const currentIdx = Math.max(
    0,
    ORDER.indexOf(incident.status === "CANCELLED" ? "RESOLVED" : incident.status)
  );

  return (
    <div className="space-y-4">
      <button onClick={() => navigate(-1)} className="text-sm text-slate-500 hover:text-slate-800">
        ← Retour
      </button>

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-slate-400">{incidentRef(incident.id)}</p>
          <h1 className="text-2xl font-bold text-slate-900">{incident.title}</h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <StatusBadge status={incident.status} />
          {canEdit && !editing && (
            <button
              onClick={() => setEditing(true)}
              className="px-3 py-1.5 text-sm rounded-xl bg-blue-50 hover:bg-blue-100
                text-blue-700 font-semibold border border-blue-200 transition-colors"
            >
              ✏️ Modifier
            </button>
          )}
          {canDelete && (
            <button
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="px-3 py-1.5 text-sm rounded-xl bg-red-600 hover:bg-red-700
                text-white font-semibold disabled:opacity-50 transition-colors"
            >
              {deleteMutation.isPending ? "…" : "🗑 Supprimer"}
            </button>
          )}
        </div>
      </div>

      {/* Edit form */}
      {editing && (
        <EditForm
          incident={incident}
          onCancel={() => setEditing(false)}
          onSaved={handleSaved}
        />
      )}

      <div className="grid lg:grid-cols-[1fr_280px] gap-4">
        <div className="space-y-4">

          {/* Infos */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-400 uppercase">Type</p>
              <p className="font-medium text-slate-800">{incident.category}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 uppercase">Priorité</p>
              <PriorityBadge priority={incident.priority} />
            </div>
            <div>
              <p className="text-xs text-slate-400 uppercase">Localisation</p>
              <p className="text-slate-800">{incident.address ?? "—"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 uppercase">Signalé le</p>
              <p className="text-slate-800">
                {new Date(incident.created_at).toLocaleString("fr-FR")}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-slate-400 uppercase">Description</p>
              <p className="text-slate-700 mt-1">{incident.description}</p>
            </div>
            {incident.photo_url && (
              <div className="sm:col-span-2">
                <p className="text-xs text-slate-400 uppercase mb-1">Photo</p>
                <img
                  src={incident.photo_url}
                  alt="Photo de l'incident"
                  className="rounded-xl max-h-64 object-cover w-full"
                />
              </div>
            )}
          </div>

          {/* Suivi */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <p className="text-sm font-semibold text-slate-900 mb-4">Suivi de l'incident</p>
            {incident.status === "CANCELLED" ? (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-red-50 border border-red-200">
                <span className="text-xl">❌</span>
                <div>
                  <p className="text-sm font-semibold text-red-700">Incident annulé</p>
                  <p className="text-xs text-red-500 mt-0.5">
                    Ce signalement n'a pas été retenu par les services de la ville.
                  </p>
                </div>
              </div>
            ) : (
              <ol className="space-y-4">
                {STEPS.map((step, idx) => {
                  const done = idx <= currentIdx;
                  const active = idx === currentIdx;
                  return (
                    <li key={step.key} className="flex gap-3">
                      <div className={`mt-0.5 w-3 h-3 rounded-full shrink-0 transition-colors
                        ${done ? (active ? "bg-blue-600 ring-4 ring-blue-100" : "bg-blue-400") : "bg-slate-200"}`}
                      />
                      <div>
                        <p className={`text-sm font-medium
                          ${active ? "text-blue-700" : done ? "text-slate-900" : "text-slate-400"}`}>
                          {step.label}
                          {active && step.key !== "RESOLVED" && (
                            <span className="ml-2 text-xs font-normal text-blue-500">← En cours</span>
                          )}
                        </p>
                        {done && (
                          <p className="text-xs text-slate-400">
                            {new Date(idx === 0 ? incident.created_at : incident.updated_at).toLocaleString("fr-FR", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* Note info si éditable */}
          {canEdit && !editing && (
            <div className="flex items-start gap-2.5 bg-blue-50 border border-blue-100 rounded-xl p-3">
              <span className="text-blue-400 shrink-0 mt-0.5">ℹ️</span>
              <p className="text-xs text-blue-700">
                Vous pouvez modifier ce signalement tant qu'il n'a pas encore été pris en charge
                par les services de la ville.
              </p>
            </div>
          )}
        </div>

        {/* Carte */}
        <div className="space-y-4">
          <div className="h-56 rounded-2xl overflow-hidden border border-slate-100 bg-white">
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
    </div>
  );
}
