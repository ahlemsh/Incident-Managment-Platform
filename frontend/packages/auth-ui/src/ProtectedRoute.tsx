import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";

interface Props {
  children: React.ReactNode;
  redirectTo?: string;
  /** Si défini, seul ce rôle peut accéder */
  role?: "citizen" | "technician" | "admin";
}

export function ProtectedRoute({ children, redirectTo = "/login", role }: Props) {
  const { isAuthenticated, isLoading, user, mustChangePassword } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <svg className="w-10 h-10 animate-spin text-blue-600 mx-auto"
            viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10"
              stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor"
              d="M4 12a8 8 0 018-8v8H4z"/>
          </svg>
          <p className="mt-3 text-sm text-gray-500">Chargement…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  // Redirect to change-password if required (first login technicien)
  if (mustChangePassword && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }

  // Role check
  if (role && user?.role !== role) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-4xl mb-4">🚫</p>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Accès refusé</h2>
          <p className="text-gray-500">
            Cette section est réservée aux{" "}
            {role === "admin" ? "administrateurs" :
             role === "technician" ? "techniciens" : "citoyens"}.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
