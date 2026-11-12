import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { incidentsApi } from "@smartcity/api-client";
import { useAuth } from "@smartcity/auth-ui";

export default function DashboardPage() {
  const { user } = useAuth();
  const { data: incidents } = useQuery({
    queryKey: ["my-incidents"],
    queryFn: () => incidentsApi.getAll({ limit: 200 }),
  });

  const total      = incidents?.length ?? 0;
  const opened     = incidents?.filter((i) => ["CREATED", "SCORED", "DISPATCHED"].includes(i.status)).length ?? 0;
  const inProgress = incidents?.filter((i) => i.status === "ACCEPTED").length ?? 0;
  const resolved   = incidents?.filter((i) => i.status === "RESOLVED").length ?? 0;

  const stats = [
    { label: "Total",     value: total,      color: "text-slate-900", bg: "bg-white",      border: "border-slate-200", to: "/incidents" },
    { label: "Ouverts",   value: opened,     color: "text-blue-600",  bg: "bg-blue-50",    border: "border-blue-100",  to: "/incidents?tab=open" },
    { label: "En cours",  value: inProgress, color: "text-yellow-600", bg: "bg-yellow-50", border: "border-yellow-100", to: "/incidents?tab=inprogress" },
    { label: "Résolus",   value: resolved,   color: "text-green-600", bg: "bg-green-50",   border: "border-green-100", to: "/incidents?tab=resolved" },
  ];

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl min-h-[320px] bg-slate-900 text-white">
        <img
          src="https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1600&q=80"
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-900/55 to-transparent" />
        <div className="relative z-10 p-8 sm:p-12 max-w-xl">
          <p className="text-xs uppercase tracking-[0.2em] text-blue-200 mb-3">Smart City</p>
          <h1 className="text-3xl sm:text-4xl font-bold leading-tight">
            Ensemble pour une ville plus propre et plus sûre
          </h1>
          <p className="mt-3 text-slate-200 text-sm sm:text-base">
            Signalez un incident, suivez son évolution, contribuez à améliorer votre cadre de vie.
          </p>
          <Link
            to="/incidents/new"
            className="inline-flex mt-6 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 rounded-xl text-sm font-semibold shadow-lg"
          >
            Signaler un incident
          </Link>
        </div>
      </section>

      {/* Stats cliquables */}
      <section>
        <h2 className="text-sm font-semibold text-slate-500 mb-3">Mes signalements</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {stats.map(({ label, value, color, bg, border, to }) => (
            <Link
              key={label}
              to={to}
              className={`rounded-2xl border ${bg} ${border} shadow-sm p-5 hover:shadow-md transition-all`}
            >
              <p className={`text-3xl font-bold ${color}`}>{value}</p>
              <p className="text-sm font-medium text-slate-600 mt-1">{label}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Raccourcis */}
      <section>
        <h2 className="text-sm font-semibold text-slate-500 mb-3">Accès rapide</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { to: "/map",           icon: "🗺️", title: "Carte",          subtitle: "Incidents autour de moi" },
            { to: "/incidents/new", icon: "➕", title: "Nouveau signalement", subtitle: "Signaler un problème" },
            { to: "/notifications", icon: "🔔", title: "Notifications",   subtitle: "Mes alertes" },
            { to: "/profile",       icon: "👤", title: "Mon profil",      subtitle: user?.first_name ?? "Compte" },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:border-blue-200 hover:shadow-md transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-xl mb-3">
                {item.icon}
              </div>
              <p className="font-semibold text-slate-900">{item.title}</p>
              <p className="text-xs text-slate-500 mt-1">{item.subtitle}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
