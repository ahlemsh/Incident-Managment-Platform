import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Spinner } from "@smartcity/ui";

interface Props {
  children: React.ReactNode;
  /** Redirect here if not authenticated. Default: /login */
  redirectTo?: string;
}

export default function ProtectedRoute({ children, redirectTo = "/welcome" }: Props) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // Still checking localStorage / refreshing token
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <Spinner size="lg" />
          <p className="mt-4 text-sm text-gray-500">Chargement…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Save the intended destination so we can redirect back after login
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  return <>{children}</>;
}
