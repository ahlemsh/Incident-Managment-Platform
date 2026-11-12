import { useQuery } from "@tanstack/react-query";
import { incidentsApi } from "@smartcity/api-client";
import { Spinner } from "@smartcity/ui";
import CityMap from "../components/CityMap";

export default function MapPage() {
  const { data: incidents, isLoading } = useQuery({
    queryKey: ["incidents"],
    queryFn: () => incidentsApi.getAll({ limit: 200 }),
    refetchInterval: 30_000, // refresh toutes les 30 secondes
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">Carte temps réel</h1>
        <span className="text-xs text-slate-400 bg-slate-100 px-3 py-1 rounded-full">
          {incidents?.filter(i => i.latitude != null).length ?? 0} incidents · actualisation auto 30s
        </span>
      </div>
      <div className="h-[640px] rounded-2xl overflow-hidden border border-slate-100 bg-white shadow-sm">
        <CityMap incidents={incidents} height="100%" />
      </div>
    </div>
  );
}
