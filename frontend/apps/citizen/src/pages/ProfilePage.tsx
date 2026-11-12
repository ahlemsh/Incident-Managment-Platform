import React, { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "@smartcity/auth-ui";
import { incidentsApi, authApi } from "@smartcity/api-client";
import { StatusBadge } from "@smartcity/ui";
import toast from "react-hot-toast";

// ── Password change ────────────────────────────────────────────────────────

function ChangePasswordSection() {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [show, setShow] = useState(false);

  const mutation = useMutation({
    mutationFn: () =>
      authApi.changePassword({ current_password: form.current, new_password: form.next }),
    onSuccess: () => {
      toast.success("Mot de passe modifié !");
      setForm({ current: "", next: "", confirm: "" });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.detail ?? "Erreur lors du changement."),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.next !== form.confirm) return toast.error("Les mots de passe ne correspondent pas.");
    if (form.next.length < 8) return toast.error("Minimum 8 caractères.");
    mutation.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {(["current", "next", "confirm"] as const).map((field) => {
        const labels = {
          current: "Mot de passe actuel",
          next: "Nouveau mot de passe",
          confirm: "Confirmer",
        };
        return (
          <div key={field}>
            <label className="block text-xs font-medium text-gray-500 mb-1">{labels[field]}</label>
            <input
              type={show ? "text" : "password"}
              value={form[field]}
              onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))}
              required
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm
                focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-gray-50"
              placeholder="••••••••"
            />
          </div>
        );
      })}
      <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer select-none">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="rounded" />
        Afficher les mots de passe
      </label>
      <button
        type="submit"
        disabled={mutation.isPending}
        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300
          text-white text-sm font-semibold rounded-xl transition-colors
          flex items-center justify-center gap-2"
      >
        {mutation.isPending
          ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Modification…</>
          : "Confirmer"}
      </button>
    </form>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const { user } = useAuth();
  const [showPwd, setShowPwd] = useState(false);

  const { data: incidents } = useQuery({
    queryKey: ["incidents"],
    queryFn: () => incidentsApi.getAll({ limit: 200 }),
  });

  const stats = [
    { label: "Total",    value: incidents?.length ?? 0,                                                                      color: "text-slate-900", bg: "bg-white",      border: "border-slate-200", to: "/incidents" },
    { label: "Ouverts",  value: incidents?.filter((i) => ["CREATED","SCORED","DISPATCHED"].includes(i.status)).length ?? 0,  color: "text-blue-600",  bg: "bg-blue-50",    border: "border-blue-100",  to: "/incidents?tab=open" },
    { label: "En cours", value: incidents?.filter((i) => i.status === "ACCEPTED").length ?? 0,                                color: "text-amber-600", bg: "bg-amber-50",   border: "border-amber-100", to: "/incidents?tab=inprogress" },
    { label: "Résolus",  value: incidents?.filter((i) => i.status === "RESOLVED").length ?? 0,                               color: "text-green-600", bg: "bg-green-50",   border: "border-green-100", to: "/incidents?tab=resolved" },
  ];

  const recent = (incidents ?? []).slice(0, 5);
  const initials = user
    ? `${user.first_name?.[0] ?? ""}${user.last_name?.[0] ?? ""}`.toUpperCase()
    : "?";

  return (
    <div className="w-full space-y-6">

      {/* ── Hero banner ──────────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 p-6 sm:p-8 text-white">
        {/* Decorative circles */}
        <div className="absolute -top-12 -right-12 w-48 h-48 bg-white/5 rounded-full" />
        <div className="absolute -bottom-8 -left-8 w-36 h-36 bg-white/5 rounded-full" />

        <div className="relative flex flex-col sm:flex-row sm:items-center gap-5">
          {/* Avatar */}
          {user?.avatar_url ? (
            <img src={user.avatar_url} alt="Avatar"
              className="w-20 h-20 rounded-2xl object-cover border-2 border-white/30 shadow-lg shrink-0" />
          ) : (
            <div className="w-20 h-20 rounded-2xl bg-white/20 border-2 border-white/30 shadow-lg
              flex items-center justify-center text-3xl font-bold shrink-0">
              {initials}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold">{user?.first_name} {user?.last_name}</h1>
              <span className="px-2.5 py-0.5 bg-white/20 rounded-full text-xs font-medium">🏙️ Citoyen</span>
            </div>
            <p className="text-blue-100 text-sm">{user?.email}</p>
            {(user as any)?.phone && (
              <p className="text-blue-200 text-sm mt-0.5">📞 {(user as any).phone}</p>
            )}
          </div>
        </div>

        {/* Stats row */}
        <div className="relative mt-6 grid grid-cols-4 gap-3">
          {stats.map(({ label, value, to }) => (
            <Link
              key={label}
              to={to}
              className="bg-white/10 backdrop-blur-sm rounded-xl p-3 text-center hover:bg-white/20 transition-colors"
            >
              <p className="text-2xl font-bold">{value}</p>
              <p className="text-xs text-blue-100 mt-0.5">{label}</p>
            </Link>
          ))}
        </div>
      </div>

      {/* ── 2-col grid on desktop ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Left — main column (2/3) */}
        <div className="lg:col-span-2 space-y-6">

          {/* Recent incidents */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900">Mes signalements récents</h2>
              <Link to="/incidents"
                className="text-xs text-blue-600 hover:text-blue-700 font-medium hover:underline">
                Voir tout →
              </Link>
            </div>
            {recent.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-3xl mb-2">📋</p>
                <p className="text-sm text-gray-500">Aucun signalement pour l'instant</p>
                <Link to="/incidents/new"
                  className="mt-3 inline-block text-sm text-blue-600 hover:underline">
                  Créer mon premier signalement →
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-gray-50">
                {recent.map((inc) => (
                  <Link key={inc.id} to={`/incidents/${inc.id}`}
                    className="flex items-center justify-between px-6 py-4 hover:bg-gray-50/80 transition-colors group">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center shrink-0
                        group-hover:bg-blue-100 transition-colors">
                        <span className="text-base">📍</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{inc.title}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{inc.category}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 ml-3">
                      <StatusBadge status={inc.status} />
                      <svg className="w-4 h-4 text-gray-300 group-hover:text-gray-400 transition-colors"
                        fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Quick actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Link to="/incidents/new"
              className="flex items-center gap-4 bg-blue-600 hover:bg-blue-700 transition-colors
                rounded-2xl p-5 text-white group">
              <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center text-xl shrink-0">
                ➕
              </div>
              <div>
                <p className="font-semibold">Nouveau signalement</p>
                <p className="text-xs text-blue-100 mt-0.5">Signalez un incident dans votre ville</p>
              </div>
            </Link>
            <Link to="/map"
              className="flex items-center gap-4 bg-white hover:bg-gray-50 transition-colors
                border border-gray-200 rounded-2xl p-5 text-gray-900 group">
              <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center text-xl shrink-0">
                🗺️
              </div>
              <div>
                <p className="font-semibold">Voir la carte</p>
                <p className="text-xs text-gray-500 mt-0.5">Incidents géolocalisés près de vous</p>
              </div>
            </Link>
          </div>
        </div>

        {/* Right — sidebar (1/3) */}
        <div className="space-y-6">

          {/* Infos personnelles */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900 text-sm">Informations</h2>
            </div>
            <div className="divide-y divide-gray-50">
              {[
                { label: "Prénom", value: user?.first_name, icon: "👤" },
                { label: "Nom", value: user?.last_name, icon: "👤" },
                { label: "Email", value: user?.email, icon: "✉️" },
                { label: "Téléphone", value: (user as any)?.phone ?? "—", icon: "📞" },
              ].map(({ label, value, icon }) => (
                <div key={label} className="flex items-center gap-3 px-5 py-3">
                  <span className="text-sm shrink-0">{icon}</span>
                  <div className="min-w-0">
                    <p className="text-xs text-gray-400">{label}</p>
                    <p className="text-sm font-medium text-gray-900 truncate">{value || "—"}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Sécurité */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <button
              onClick={() => setShowPwd((v) => !v)}
              className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center shrink-0">
                  🔒
                </div>
                <div className="text-left">
                  <p className="text-sm font-semibold text-gray-900">Sécurité</p>
                  <p className="text-xs text-gray-400">Changer le mot de passe</p>
                </div>
              </div>
              <svg className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${showPwd ? "rotate-180" : ""}`}
                fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {showPwd && (
              <div className="px-5 pb-5 border-t border-gray-100 pt-4">
                <ChangePasswordSection />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
