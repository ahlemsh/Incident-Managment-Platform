import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@smartcity/auth-ui";
import { techniciansApi, assignmentsApi, authApi } from "@smartcity/api-client";
import toast from "react-hot-toast";

// ── Config disponibilité ───────────────────────────────────────────────────

type AvailStatus = "available" | "busy" | "offline";

const STATUS_CONFIG: Record<AvailStatus, {
  label: string; emoji: string;
  dot: string; heroBg: string; heroText: string;
  cardBg: string; cardBorder: string; cardText: string;
}> = {
  available: {
    label: "Disponible", emoji: "🟢",
    dot: "bg-green-400",
    heroBg: "from-green-600 via-green-700 to-emerald-800",
    heroText: "text-green-100",
    cardBg: "bg-green-50", cardBorder: "border-green-200", cardText: "text-green-700",
  },
  busy: {
    label: "En intervention", emoji: "🟡",
    dot: "bg-yellow-400",
    heroBg: "from-yellow-600 via-yellow-700 to-orange-700",
    heroText: "text-yellow-100",
    cardBg: "bg-yellow-50", cardBorder: "border-yellow-200", cardText: "text-yellow-700",
  },
  offline: {
    label: "Hors ligne", emoji: "⚫",
    dot: "bg-gray-400",
    heroBg: "from-slate-700 via-slate-800 to-slate-900",
    heroText: "text-slate-300",
    cardBg: "bg-gray-50", cardBorder: "border-gray-200", cardText: "text-gray-600",
  },
};

// ── Change password ────────────────────────────────────────────────────────

function ChangePasswordForm({ onCancel }: { onCancel: () => void }) {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [show, setShow] = useState(false);

  const mutation = useMutation({
    mutationFn: () =>
      authApi.changePassword({ current_password: form.current, new_password: form.next }),
    onSuccess: () => { toast.success("Mot de passe modifié !"); onCancel(); },
    onError: (err: any) => toast.error(err?.response?.data?.detail ?? "Erreur."),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.next !== form.confirm) return toast.error("Les mots de passe ne correspondent pas.");
    if (form.next.length < 8) return toast.error("Minimum 8 caractères.");
    mutation.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-4 border-t border-gray-100">
      {[
        { key: "current", label: "Mot de passe actuel" },
        { key: "next",    label: "Nouveau mot de passe" },
        { key: "confirm", label: "Confirmer" },
      ].map(({ key, label }) => (
        <div key={key}>
          <label className="block text-xs text-gray-500 mb-1">{label}</label>
          <input
            type={show ? "text" : "password"}
            value={form[key as keyof typeof form]}
            onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
            required
            className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm
              bg-gray-50 focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500"
            placeholder="••••••••"
          />
        </div>
      ))}
      <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer select-none">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="rounded" />
        Afficher les mots de passe
      </label>
      <div className="flex gap-2">
        <button type="button" onClick={onCancel}
          className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50 transition-colors">
          Annuler
        </button>
        <button type="submit" disabled={mutation.isPending}
          className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 disabled:bg-green-300
            text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors">
          {mutation.isPending
            ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />…</>
            : "Confirmer"}
        </button>
      </div>
    </form>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [locState, setLocState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [showPwd, setShowPwd] = useState(false);

  const { data: profile, isLoading } = useQuery({
    queryKey: ["technician-me"],
    queryFn: () => techniciansApi.getMe(),
    retry: 1,
  });

  const { data: assignments } = useQuery({
    queryKey: ["assignments", "technician", user?.id],
    queryFn: () => assignmentsApi.getByTechnician(user!.id),
    enabled: !!user?.id,
  });

  const locationMutation = useMutation({
    mutationFn: (data: { latitude: number; longitude: number }) =>
      techniciansApi.updateMyLocation(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["technician-me"] });
      toast.success("Position mise à jour !");
      setLocState("success");
    },
    onError: () => { toast.error("Impossible de mettre à jour la position."); setLocState("error"); },
  });

  const statusMutation = useMutation({
    mutationFn: (availability_status: string) =>
      techniciansApi.updateMyLocation({ availability_status } as any),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["technician-me"] });
      toast.success("Disponibilité mise à jour !");
    },
    onError: () => toast.error("Erreur lors de la mise à jour."),
  });

  function requestLocation() {
    if (!navigator.geolocation) return toast.error("Géolocalisation non supportée.");
    setLocState("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => locationMutation.mutate({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      }),
      (err) => {
        setLocState("error");
        toast.error(err.code === err.PERMISSION_DENIED
          ? "Permission refusée — autorisez la géolocalisation dans votre navigateur."
          : "Impossible d'obtenir la position.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  // Auto-refresh toutes les 5 min si disponible
  useEffect(() => {
    if (profile?.availability_status !== "available") return;
    const id = setInterval(() => {
      navigator.geolocation?.getCurrentPosition((pos) =>
        locationMutation.mutate({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        })
      );
    }, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [profile?.availability_status]);

  const currentStatus = (profile?.availability_status ?? "offline") as AvailStatus;
  const sc = STATUS_CONFIG[currentStatus];

  const stats = [
    { label: "Missions",   value: assignments?.length ?? 0,                                           color: "text-slate-900", bg: "bg-white",      border: "border-slate-200", to: "/" },
    { label: "En attente", value: assignments?.filter((a) => a.status === "pending").length ?? 0,     color: "text-orange-600", bg: "bg-orange-50", border: "border-orange-100", to: "/?tab=upcoming" },
    { label: "Actives",    value: assignments?.filter((a) => a.status === "in_progress" || a.status === "accepted").length ?? 0, color: "text-yellow-600", bg: "bg-yellow-50", border: "border-yellow-100", to: "/?tab=current" },
    { label: "Terminées",  value: assignments?.filter((a) => a.status === "completed").length ?? 0,   color: "text-green-600", bg: "bg-green-50",   border: "border-green-100",  to: "/?tab=done" },
  ];

  const initials = user
    ? `${user.first_name?.[0] ?? ""}${user.last_name?.[0] ?? ""}`.toUpperCase()
    : "T";

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-10 h-10 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">

      {/* ── Hero banner ──────────────────────────────────────────────── */}
      <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${sc.heroBg} p-6 sm:p-8 text-white transition-all duration-500`}>
        {/* Decorative */}
        <div className="absolute -top-14 -right-14 w-56 h-56 bg-white/5 rounded-full pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-white/5 rounded-full pointer-events-none" />

        <div className="relative flex flex-col sm:flex-row sm:items-center gap-5">
          {/* Avatar + status dot */}
          <div className="relative shrink-0">
            <div className="w-20 h-20 rounded-2xl bg-white/20 border-2 border-white/30 shadow-lg
              flex items-center justify-center text-3xl font-bold">
              {initials}
            </div>
            <span className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white shadow ${sc.dot}`} />
          </div>

          {/* Infos */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold">{user?.first_name} {user?.last_name}</h1>
              <span className="px-2.5 py-0.5 bg-white/20 rounded-full text-xs font-medium">🔧 Technicien</span>
            </div>
            <p className={`text-sm ${sc.heroText}`}>{user?.email}</p>
            {profile?.specialization && (
              <p className={`text-sm ${sc.heroText} mt-0.5`}>⚙️ {profile.specialization}</p>
            )}
          </div>

          {/* Status badge desktop */}
          <div className={`hidden sm:flex items-center gap-2 px-4 py-2.5 rounded-xl
            bg-white/15 border border-white/20 backdrop-blur-sm shrink-0`}>
            <span className={`w-2.5 h-2.5 rounded-full ${sc.dot} animate-pulse`} />
            <span className="text-sm font-semibold">{sc.label}</span>
          </div>
        </div>

        {/* Stats */}
        <div className="relative mt-6 grid grid-cols-4 gap-3">
          {stats.map(({ label, value, to }) => (
            <Link
              key={label}
              to={to}
              className="bg-white/10 backdrop-blur-sm rounded-xl p-3 text-center hover:bg-white/20 transition-colors cursor-pointer"
            >
              <p className="text-2xl font-bold">{value}</p>
              <p className={`text-xs ${sc.heroText} mt-0.5`}>{label}</p>
            </Link>
          ))}
        </div>
      </div>

      {/* ── 2-col grid ───────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Left — 2/3 */}
        <div className="lg:col-span-2 space-y-6">

          {/* Disponibilité */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-semibold text-gray-900">Disponibilité</h2>
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold
                border ${sc.cardBg} ${sc.cardBorder} ${sc.cardText}`}>
                <span className={`w-2 h-2 rounded-full ${sc.dot}`} />
                {sc.label}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {(["available", "busy", "offline"] as AvailStatus[]).map((s) => {
                const c = STATUS_CONFIG[s];
                const isActive = currentStatus === s;
                return (
                  <button
                    key={s}
                    onClick={() => statusMutation.mutate(s)}
                    disabled={statusMutation.isPending || isActive}
                    className={`relative flex flex-col items-center gap-2 py-4 px-3 rounded-xl border
                      text-sm font-medium transition-all duration-200
                      ${isActive
                        ? `${c.cardBg} ${c.cardBorder} ${c.cardText} shadow-sm`
                        : "bg-gray-50 border-gray-200 text-gray-500 hover:bg-gray-100 hover:border-gray-300"
                      }`}
                  >
                    {isActive && (
                      <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-current opacity-60" />
                    )}
                    <span className={`w-3.5 h-3.5 rounded-full ${c.dot}`} />
                    <span>{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Localisation GPS */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-semibold text-gray-900">Position GPS</h2>
              {locState === "success" && (
                <span className="flex items-center gap-1.5 text-xs text-green-600 font-medium">
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                  Mis à jour
                </span>
              )}
            </div>

            {/* Coordonnées actuelles */}
            <div className={`flex items-center gap-4 p-4 rounded-xl mb-5 border transition-colors
              ${profile?.latitude != null
                ? "bg-green-50 border-green-100"
                : "bg-gray-50 border-gray-100"}`}>
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0
                ${profile?.latitude != null ? "bg-green-100" : "bg-gray-100"}`}>
                <svg className={`w-5 h-5 ${profile?.latitude != null ? "text-green-600" : "text-gray-400"}`}
                  fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round"
                    d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              {profile?.latitude != null ? (
                <div>
                  <p className="text-sm font-semibold text-green-700">Position connue</p>
                  <p className="text-xs font-mono text-green-600 mt-0.5">
                    {profile.latitude.toFixed(6)}, {profile.longitude!.toFixed(6)}
                  </p>
                  <p className="text-xs text-green-500 mt-0.5">
                    Latitude: {profile.latitude.toFixed(4)}° — Longitude: {profile.longitude!.toFixed(4)}°
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-semibold text-gray-600">Position inconnue</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Partagez votre position pour recevoir des missions à proximité
                  </p>
                </div>
              )}
            </div>

            <button
              onClick={requestLocation}
              disabled={locState === "loading" || locationMutation.isPending}
              className="w-full flex items-center justify-center gap-2.5 py-3.5 px-6
                bg-green-600 hover:bg-green-700 active:bg-green-800
                disabled:bg-green-300 disabled:cursor-not-allowed
                text-white font-semibold rounded-xl text-sm transition-colors shadow-sm"
            >
              {locState === "loading" || locationMutation.isPending ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Localisation en cours…
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round"
                      d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
                  </svg>
                  {profile?.latitude != null ? "Mettre à jour ma position" : "Partager ma position"}
                </>
              )}
            </button>

            <p className="mt-3 text-center text-xs text-gray-400">
              📡 Mise à jour automatique toutes les 5 minutes quand vous êtes disponible
            </p>
          </div>
        </div>

        {/* Right sidebar — 1/3 */}
        <div className="space-y-6">

          {/* Infos personnelles */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900 text-sm">Informations</h2>
            </div>
            <div className="divide-y divide-gray-50">
              {[
                { label: "Prénom",         value: user?.first_name,            icon: "👤" },
                { label: "Nom",            value: user?.last_name,             icon: "👤" },
                { label: "Email",          value: user?.email,                 icon: "✉️" },
                { label: "Spécialisation", value: profile?.specialization,     icon: "🔧" },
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
              <div className="px-5 pb-5">
                <ChangePasswordForm onCancel={() => setShowPwd(false)} />
              </div>
            )}
          </div>

          {/* Info auto-refresh */}
          <div className="rounded-xl bg-green-50 border border-green-100 p-4">
            <div className="flex gap-2.5">
              <span className="text-green-500 shrink-0 mt-0.5">ℹ️</span>
              <p className="text-xs text-green-700 leading-relaxed">
                Votre position est partagée en temps réel avec la centrale de dispatching
                pour optimiser l'affectation des interventions.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
