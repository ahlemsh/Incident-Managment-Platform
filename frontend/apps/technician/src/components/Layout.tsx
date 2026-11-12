import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { cn } from "@smartcity/ui";
import { useAuth } from "@smartcity/auth-ui";
import toast from "react-hot-toast";

const navItems = [
  { to: "/", label: "Mes interventions", icon: "🔧" },
  { to: "/map", label: "Carte", icon: "🗺️" },
  { to: "/profile", label: "Profil", icon: "👤" },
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
      <aside className="hidden md:flex w-56 shrink-0 bg-[#0f2744] text-white flex-col sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <img src={`${import.meta.env.BASE_URL}logo-smartcity.png`} alt="" className="h-8 w-8 object-contain" />
            <div>
              <p className="text-sm font-bold">Smart City</p>
              <p className="text-[11px] text-slate-300">Technicien</p>
            </div>
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium",
                  isActive ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-white/10"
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
            <button onClick={handleLogout} className="mt-3 w-full text-xs border border-white/20 rounded-lg py-2 text-slate-300">
              Déconnexion
            </button>
          </div>
        )}
      </aside>

      <div className="flex-1 flex flex-col min-h-screen">
        <header className="md:hidden bg-[#0f2744] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-50">
          <span className="font-bold">Smart City</span>
          <button onClick={handleLogout} className="text-xs border border-white/20 px-3 py-1.5 rounded-lg">
            Déconnexion
          </button>
        </header>
        <main className="flex-1 p-4 md:p-6 pb-24 md:pb-6">
          <Outlet />
        </main>
        <nav className="md:hidden border-t border-gray-200 bg-white sticky bottom-0 z-50">
          <ul className="flex justify-around">
            {navItems.map(({ to, label, icon }) => (
              <li key={to} className="flex-1">
                <NavLink
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) =>
                    cn("flex flex-col items-center gap-0.5 px-2 py-2.5 text-[11px] font-medium", isActive ? "text-blue-600" : "text-gray-500")
                  }
                >
                  <span className="text-lg">{icon}</span>
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
