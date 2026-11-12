import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { cn } from "@smartcity/ui";
import { useAuth } from "@smartcity/auth-ui";
import toast from "react-hot-toast";

const navItems = [
  { to: "/", label: "Tableau de bord", icon: "📊" },
  { to: "/incidents", label: "Incidents", icon: "🚨" },
  { to: "/users", label: "Utilisateurs", icon: "👥" },
  { to: "/technicians", label: "Techniciens", icon: "🔧" },
  { to: "/assignments", label: "Affectations", icon: "📋" },
  { to: "/map", label: "Carte", icon: "🗺️" },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    toast.success("Déconnexion réussie.");
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen flex bg-[#f4f7fb]">
      <aside className="w-60 shrink-0 bg-[#0f2744] text-white flex flex-col sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <img src={`${import.meta.env.BASE_URL}logo-smartcity.png`} alt="" className="h-8 w-8 object-contain" />
            <div>
              <p className="text-sm font-bold leading-tight">Smart City</p>
              <p className="text-[11px] text-slate-300">Administration</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
                )
              }
            >
              <span>{icon}</span>
              {label}
            </NavLink>
          ))}
        </nav>

        {user && (
          <div className="px-4 py-4 border-t border-white/10">
            <p className="text-sm font-medium truncate">{user.first_name} {user.last_name}</p>
            <p className="text-xs text-slate-400 truncate mb-3">{user.email}</p>
            <button
              onClick={handleLogout}
              className="w-full text-xs text-slate-300 hover:text-white border border-white/20 rounded-lg py-2"
            >
              Déconnexion
            </button>
          </div>
        )}
      </aside>

      <div className="flex-1 flex flex-col min-h-screen overflow-auto">
        <header className="bg-white border-b border-slate-100 px-6 py-4 sticky top-0 z-10">
          <h1 className="text-lg font-semibold text-slate-900">Tableau de bord</h1>
        </header>
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
