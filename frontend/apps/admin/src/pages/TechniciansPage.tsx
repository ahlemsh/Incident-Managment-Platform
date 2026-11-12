import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { techniciansApi, apiClient } from "@smartcity/api-client";
import { Badge, Spinner, Button } from "@smartcity/ui";
import type { AvailabilityStatus, Specialization } from "@smartcity/types";
import { SPECIALIZATIONS, SPECIALIZATION_CONFIG } from "@smartcity/types";
import toast from "react-hot-toast";
import Pagination from "../components/Pagination";

const PAGE_SIZE = 10;

const availabilityColor: Record<AvailabilityStatus, "green" | "yellow" | "gray"> = {
  available: "green", busy: "yellow", offline: "gray",
};
const availabilityLabel: Record<AvailabilityStatus, string> = {
  available: "Disponible", busy: "Occupé", offline: "Hors ligne",
};

// ── Reusable specialization badge ─────────────────────────────────────────

function SpecBadge({ spec }: { spec: string | null }) {
  if (!spec) return <span className="text-gray-400 text-sm">—</span>;
  const cfg = SPECIALIZATION_CONFIG[spec as Specialization];
  if (!cfg) return <span className="text-gray-600 text-sm">{spec}</span>;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full
      text-xs font-semibold border ${cfg.bg} ${cfg.border} ${cfg.color}`}>
      {cfg.icon} {spec}
    </span>
  );
}

// ── Inline specialization editor ─────────────────────────────────────────

function InlineSpecEditor({
  technicianId, current, onDone,
}: {
  technicianId: string;
  current: string | null;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState<Specialization | "">(
    (current as Specialization | null) ?? ""
  );

  const mutation = useMutation({
    mutationFn: (spec: string) =>
      techniciansApi.update(technicianId, { specialization: spec } as any),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["technicians"] });
      toast.success("Spécialisation mise à jour !");
      onDone();
    },
    onError: () => toast.error("Erreur lors de la mise à jour."),
  });

  return (
    <div className="flex items-center gap-2">
      <select
        value={value}
        onChange={(e) => setValue(e.target.value as Specialization)}
        autoFocus
        className="px-2 py-1.5 border border-blue-400 rounded-lg text-sm
          focus:outline-none focus:ring-2 focus:ring-blue-500/30 bg-white min-w-[160px]"
      >
        <option value="">— Choisir —</option>
        {SPECIALIZATIONS.map((s) => (
          <option key={s} value={s}>{SPECIALIZATION_CONFIG[s].icon} {s}</option>
        ))}
      </select>
      <button
        onClick={() => value && mutation.mutate(value)}
        disabled={!value || mutation.isPending}
        className="px-2.5 py-1.5 bg-green-600 hover:bg-green-700 disabled:bg-gray-200
          text-white text-xs font-semibold rounded-lg transition-colors"
      >
        {mutation.isPending ? "…" : "✓"}
      </button>
      <button
        onClick={onDone}
        className="px-2.5 py-1.5 border border-gray-200 text-gray-500 text-xs rounded-lg hover:bg-gray-50"
      >
        ✕
      </button>
    </div>
  );
}

// ── Create technician modal ───────────────────────────────────────────────

interface CreateForm {
  first_name: string; last_name: string;
  email: string; phone: string;
  specialization: Specialization | "";
  default_password: string;
}

function CreateTechnicianModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CreateForm>({
    first_name: "", last_name: "", email: "",
    phone: "", specialization: "", default_password: "",
  });
  const [showPwd, setShowPwd] = useState(false);
  const [created, setCreated] = useState<{
    email: string; password: string; specialization: string;
  } | null>(null);

  function set(field: keyof CreateForm) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm(p => ({ ...p, [field]: e.target.value }));
  }

  const mutation = useMutation({
    mutationFn: (data: CreateForm) =>
      apiClient.post("/v1/auth/admin/create-technician", {
        first_name:       data.first_name,
        last_name:        data.last_name,
        email:            data.email,
        phone:            data.phone || undefined,
        specialization:   data.specialization || undefined,
        default_password: data.default_password,
      }).then(r => r.data),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["technicians"] });
      setCreated({
        email: vars.email,
        password: vars.default_password,
        specialization: vars.specialization || "",
      });
      toast.success("Technicien créé avec succès !");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.detail ?? "Erreur lors de la création.");
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.first_name || !form.last_name || !form.email || !form.default_password) {
      toast.error("Tous les champs obligatoires doivent être remplis.");
      return;
    }
    mutation.mutate(form);
  }

  if (created) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8 text-center">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/>
            </svg>
          </div>
          <h3 className="text-xl font-bold text-gray-900 mb-2">Technicien créé ✓</h3>
          <p className="text-gray-500 text-sm mb-6">
            Transmettez ces identifiants au technicien.
          </p>
          <div className="bg-gray-50 rounded-xl p-4 text-left space-y-3 mb-6">
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide">Email</p>
              <p className="font-mono text-sm font-semibold text-gray-800">{created.email}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide">Mot de passe par défaut</p>
              <p className="font-mono text-sm font-semibold text-gray-800">{created.password}</p>
            </div>
            {created.specialization && (
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Spécialisation</p>
                <SpecBadge spec={created.specialization} />
              </div>
            )}
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide">URL de connexion</p>
              <p className="font-mono text-xs text-blue-600">http://localhost:3001/technician/login</p>
            </div>
          </div>
          <Button onClick={onClose} className="w-full">Fermer</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 sticky top-0 bg-white z-10">
          <h3 className="text-lg font-bold text-gray-900">Créer un technicien</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Prénom *</label>
              <input type="text" value={form.first_name} onChange={set("first_name")} required
                className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm outline-none
                  focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500" placeholder="Mohamed"/>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nom *</label>
              <input type="text" value={form.last_name} onChange={set("last_name")} required
                className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm outline-none
                  focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500" placeholder="Ben Ali"/>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
            <input type="email" value={form.email} onChange={set("email")} required
              className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm outline-none
                focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              placeholder="technicien@smartcity.dz"/>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Téléphone</label>
            <input type="tel" value={form.phone} onChange={set("phone")}
              className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm outline-none
                focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500" placeholder="0555 123 456"/>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Spécialisation</label>
            <select value={form.specialization} onChange={set("specialization")}
              className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm outline-none
                focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 bg-white">
              <option value="">— Sélectionner une spécialisation —</option>
              {SPECIALIZATIONS.map((s) => (
                <option key={s} value={s}>{SPECIALIZATION_CONFIG[s].icon} {s}</option>
              ))}
            </select>
            {form.specialization && (
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xs text-gray-500">Aperçu :</span>
                <SpecBadge spec={form.specialization} />
              </div>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Mot de passe par défaut *
            </label>
            <div className="relative">
              <input
                type={showPwd ? "text" : "password"}
                value={form.default_password}
                onChange={set("default_password")}
                required minLength={4}
                className="w-full px-3 py-2.5 pr-10 border border-gray-300 rounded-xl text-sm outline-none
                  focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                placeholder="Ex: N° CIN ou email du technicien"/>
              <button type="button" onClick={() => setShowPwd(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm">
                {showPwd ? "🙈" : "👁️"}
              </button>
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-xl text-sm
                font-medium hover:bg-gray-50 transition-colors">
              Annuler
            </button>
            <button type="submit" disabled={mutation.isPending}
              className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300
                text-white rounded-xl text-sm font-semibold transition-colors
                flex items-center justify-center gap-2">
              {mutation.isPending ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                  </svg>
                  Création…
                </>
              ) : "Créer le technicien"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────

export default function TechniciansPage() {
  const [showModal, setShowModal]     = useState(false);
  const [editingSpecId, setEditingSpecId] = useState<string | null>(null);
  const [search, setSearch]           = useState("");
  const [page, setPage]               = useState(1);

  const { data: technicians, isLoading } = useQuery({
    queryKey: ["technicians"],
    queryFn: () => techniciansApi.getAll({ limit: 200 }),
  });

  const filtered = useMemo(() => {
    const list = technicians ?? [];
    if (!search.trim()) return list;
    const q = search.trim().toLowerCase();
    return list.filter(
      (t) =>
        `${t.user?.first_name ?? ""} ${t.user?.last_name ?? ""}`.toLowerCase().includes(q) ||
        (t.user?.email ?? "").toLowerCase().includes(q) ||
        (t.specialization ?? "").toLowerCase().includes(q)
    );
  }, [technicians, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage   = Math.min(page, totalPages);
  const paginated  = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function handleSearch(q: string) {
    setSearch(q);
    setPage(1);
  }

  if (isLoading) return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">
          Techniciens ({filtered.length}
          {filtered.length !== (technicians?.length ?? 0) ? ` / ${technicians?.length}` : ""})
        </h1>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700
            text-white text-sm font-semibold rounded-xl transition-colors">
          ➕ Ajouter un technicien
        </button>
      </div>

      {/* Search bar */}
      <div className="relative">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"
          fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
        </svg>
        <input
          type="text"
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="Rechercher par nom, email ou spécialisation…"
          className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-white
            focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400
            placeholder:text-gray-400"
        />
        {search && (
          <button
            onClick={() => handleSearch("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
          >
            ✕
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Technicien</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Spécialisation</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Disponibilité</th>
              <th className="px-4 py-3 text-left font-medium text-gray-500">Position</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {paginated.map((t) => (
              <tr key={t.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  {t.user ? (
                    <div>
                      <p className="font-medium text-gray-900">
                        {t.user.first_name} {t.user.last_name}
                      </p>
                      <p className="text-xs text-gray-500">{t.user.email}</p>
                    </div>
                  ) : (
                    <p className="text-gray-400 text-sm font-mono">{t.user_id.slice(0, 8)}…</p>
                  )}
                </td>
                <td className="px-4 py-3">
                  {editingSpecId === t.id ? (
                    <InlineSpecEditor
                      technicianId={t.id}
                      current={t.specialization}
                      onDone={() => setEditingSpecId(null)}
                    />
                  ) : (
                    <button
                      onClick={() => setEditingSpecId(t.id)}
                      className="flex items-center gap-2 group"
                      title="Cliquer pour modifier"
                    >
                      <SpecBadge spec={t.specialization} />
                      <svg className="w-3.5 h-3.5 text-gray-300 group-hover:text-blue-500 transition-colors shrink-0"
                        fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round"
                          d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/>
                      </svg>
                    </button>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Badge color={availabilityColor[t.availability_status]}>
                    {availabilityLabel[t.availability_status]}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-gray-500 text-xs">
                  {t.latitude != null && t.longitude != null
                    ? `${t.latitude.toFixed(4)}, ${t.longitude.toFixed(4)}`
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filtered.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-3xl mb-2">👷</p>
            <p className="text-gray-500">
              {technicians?.length === 0 ? "Aucun technicien enregistré." : "Aucun résultat."}
            </p>
            {technicians?.length === 0 && (
              <button onClick={() => setShowModal(true)}
                className="mt-4 text-sm text-blue-600 hover:underline">
                Créer le premier technicien →
              </button>
            )}
          </div>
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

      {showModal && <CreateTechnicianModal onClose={() => setShowModal(false)} />}
    </div>
  );
}
