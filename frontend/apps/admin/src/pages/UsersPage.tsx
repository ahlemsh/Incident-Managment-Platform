import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { usersApi } from "@smartcity/api-client";
import { Badge, Spinner } from "@smartcity/ui";
import type { User } from "@smartcity/types";
import Pagination from "../components/Pagination";

type Tab = "citizen" | "technician" | "admin";

const TABS: { id: Tab; label: string }[] = [
  { id: "citizen",    label: "Citoyens"    },
  { id: "technician", label: "Techniciens" },
  { id: "admin",      label: "Admins"      },
];

const PAGE_SIZE = 10;

function UserTable({ users }: { users: User[] }) {
  if (users.length === 0) {
    return (
      <p className="px-4 py-8 text-center text-slate-500">
        Aucun utilisateur dans cette catégorie.
      </p>
    );
  }
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 border-b border-slate-100">
        <tr>
          <th className="px-4 py-3 text-left font-medium text-slate-500">Nom</th>
          <th className="px-4 py-3 text-left font-medium text-slate-500">Email</th>
          <th className="px-4 py-3 text-left font-medium text-slate-500">Téléphone</th>
          <th className="px-4 py-3 text-left font-medium text-slate-500">Statut</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {users.map((u) => (
          <tr key={u.id} className="hover:bg-slate-50">
            <td className="px-4 py-3 font-medium text-slate-900">
              {u.first_name} {u.last_name}
            </td>
            <td className="px-4 py-3 text-slate-600">
              <a href={`mailto:${u.email}`} className="hover:underline text-blue-600">
                {u.email}
              </a>
            </td>
            <td className="px-4 py-3 text-slate-500">
              {u.phone
                ? <a href={`tel:${u.phone}`} className="hover:underline">{u.phone}</a>
                : "—"}
            </td>
            <td className="px-4 py-3">
              <Badge color={u.is_active ? "green" : "gray"}>
                {u.is_active ? "Actif" : "Inactif"}
              </Badge>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function UsersPage() {
  const [tab, setTab]       = useState<Tab>("citizen");
  const [search, setSearch] = useState("");
  const [page, setPage]     = useState(1);

  const { data: users, isLoading } = useQuery({
    queryKey: ["users"],
    queryFn: () => usersApi.getAll(),
  });

  const byRole = {
    citizen:    (users ?? []).filter((u) => u.role === "citizen"),
    technician: (users ?? []).filter((u) => u.role === "technician"),
    admin:      (users ?? []).filter((u) => u.role === "admin"),
  };

  const filtered = useMemo(() => {
    const list = byRole[tab];
    if (!search.trim()) return list;
    const q = search.trim().toLowerCase();
    return list.filter(
      (u) =>
        `${u.first_name} ${u.last_name}`.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? "").toLowerCase().includes(q)
    );
  }, [users, tab, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage   = Math.min(page, totalPages);
  const paginated  = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function handleTab(t: Tab) {
    setTab(t);
    setSearch("");
    setPage(1);
  }

  function handleSearch(q: string) {
    setSearch(q);
    setPage(1);
  }

  if (isLoading) return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">
        Utilisateurs ({users?.length ?? 0})
      </h1>

      {/* Onglets */}
      <div className="flex gap-2 flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => handleTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
              flex items-center gap-2 ${
              tab === t.id
                ? "bg-blue-600 text-white"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            {t.label}
            <span className={`text-xs ${tab === t.id ? "text-blue-100" : "text-slate-400"}`}>
              {byRole[t.id].length}
            </span>
          </button>
        ))}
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
          placeholder="Rechercher par nom, email ou téléphone…"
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

      {/* Tableau */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden shadow-sm">
        <UserTable users={paginated} />
        {filtered.length > 0 && (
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
