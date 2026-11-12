import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { incidentsApi } from "@smartcity/api-client";
import { Spinner, StatusBadge } from "@smartcity/ui";
import CityMap, { CATEGORY_COLORS, DEFAULT_CENTER } from "../components/CityMap";
import type { Incident } from "@smartcity/types";

export default function MapPage() {
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState<Incident | null>(null);

  const { data: incidents, isLoading } = useQuery({
    queryKey: ["incidents"],
    queryFn: () => incidentsApi.getAll({ limit: 200 }),
  });

  const filtered = useMemo(
    () => (category === "all" ? incidents : incidents?.filter((i) => i.category === category)) ?? [],
    [incidents, category]
  );

  const center: [number, number] =
    selected?.latitude != null && selected.longitude != null
      ? [selected.latitude, selected.longitude]
      : DEFAULT_CENTER;

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Carte des incidents</h1>
        <p className="text-sm text-slate-500">Filtrez et visualisez les signalements autour de vous.</p>
      </div>
      <div className="grid lg:grid-cols-[240px_1fr] gap-4">
        <aside className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 space-y-3 h-fit">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Filtres</p>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="radio" checked={category === "all"} onChange={() => setCategory("all")} />
            Tous les statuts
          </label>
          {Object.keys(CATEGORY_COLORS).map((c) => (
            <label key={c} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" checked={category === c} onChange={() => setCategory(c)} />
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: CATEGORY_COLORS[c] }} />
              {c}
            </label>
          ))}
        </aside>
        <div className="h-[560px] rounded-2xl overflow-hidden border border-slate-100 shadow-sm bg-white">
          <CityMap
            incidents={filtered}
            center={center}
            selectedId={selected?.id}
            onSelect={setSelected}
            height="100%"
          />
        </div>
      </div>
      {selected && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex items-start justify-between gap-3">
          <div>
            <p className="font-semibold text-slate-900">{selected.title}</p>
            <p className="text-sm text-slate-500">{selected.category} · {selected.address ?? "Sans adresse"}</p>
          </div>
          <StatusBadge status={selected.status} />
        </div>
      )}
    </div>
  );
}
