
import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@smartcity/ui";
import { useAuth } from "@smartcity/auth-ui";
import { notificationsApi } from "@smartcity/api-client";
import toast from "react-hot-toast";

const navItems = [
  { to: "/", label: "Accueil", icon: "🏠" },
  { to: "/incidents", label: "Mes signalements", icon: "📋" },
  { to: "/map", label: "Carte", icon: "🗺️" },
  { to: "/notifications", label: "Notifications", icon: "🔔" },
  { to: "/profile", label: "Profil", icon: "👤" },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const { data: unreadNotifs } = useQuery({
    queryKey: ["notifications-unread", user?.id],
    queryFn: () => notificationsApi.getUnread(user!.id),
    enabled: !!user?.id,
    refetchInterval: 30_000,
  });
  const unreadCount = unreadNotifs?.length ?? 0;

  async function handleLogout() {
    await logout();
    toast.success("Déconnexion réussie.");
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f7fb]">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <NavLink to="/" className="flex items-center gap-2 shrink-0">
              <img src={`${import.meta.env.BASE_URL}logo-smartcity.png`} alt="" className="h-8 w-8 object-contain" />
              <span className="font-bold text-slate-900">Smart City</span>
            </NavLink>
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map(({ to, label, icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) =>
                    cn(
                      "px-3 py-2 text-sm font-medium rounded-lg transition-colors",
                      isActive ? "text-blue-700 bg-blue-50" : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                    )
                  }
                >
                  {icon === "🔔" ? (
                    <span className="relative inline-flex items-center gap-2.5">
                      <span className="relative inline-flex items-center">
                        🔔
                        {unreadCount > 0 && (
                          <span className="absolute -top-1.5 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </span>
                        )}
                      </span>
                      {label}
                    </span>
                  ) : (
                    label
                  )}
                </NavLink>
              ))}
            </nav>
          </div>
          {user && (
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-xs font-medium text-blue-700 bg-blue-50 px-3 py-1 rounded-full">
                Citoyen
              </span>
              <button
                onClick={handleLogout}
                className="text-xs text-slate-500 hover:text-slate-800 border border-slate-200 px-3 py-1.5 rounded-lg"
              >
                Déconnexion
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6 pb-24 md:pb-8">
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
                  cn(
                    "flex flex-col items-center gap-0.5 px-2 py-2.5 text-[11px] font-medium w-full",
                    isActive ? "text-blue-600" : "text-gray-500"
                  )
                }
              >
                {icon === "🔔" ? (
                  <span className="relative inline-flex items-center">
                    <span className="text-lg">🔔</span>
                    {unreadCount > 0 && (
                      <span className="absolute -top-1.5 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-lg">{icon}</span>
                )}
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
