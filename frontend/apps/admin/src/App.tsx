import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { AuthProvider, LoginPage, ProtectedRoute, ForgotPasswordPage } from "@smartcity/auth-ui";

import Layout from "./components/Layout";
import DashboardPage from "./pages/DashboardPage";
import IncidentsPage from "./pages/IncidentsPage";
import IncidentDetailPage from "./pages/IncidentDetailPage";
import UsersPage from "./pages/UsersPage";
import TechniciansPage from "./pages/TechniciansPage";
import AssignmentsPage from "./pages/AssignmentsPage";
import MapPage from "./pages/MapPage";
import logoUrl from "/logo-smartcity.png";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

const loginConfig = {
  accentFrom: "from-blue-700",
  accentTo:   "to-indigo-700",
  appName:    "Smart City",
  appTagline: "Connectez-vous à votre espace administration",
  appDescription: "Plateforme collaborative de gestion des incidents urbains. Signalez, suivez et résolvez les problèmes de votre ville.",
  logoUrl,
  fallbackEmoji: "🏙️",
  showGoogle: false,
  showRegister: false,
  showForgot: true,
  redirectTo: "/",
  features: [
    { icon: "📍", text: "Géolocalisation précise des incidents" },
    { icon: "🔔", text: "Notifications en temps réel" },
    { icon: "🔧", text: "Suivi par des techniciens qualifiés" },
    { icon: "📊", text: "Tableau de bord transparent" },
  ],
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename="/admin">
        <AuthProvider>
          <Routes>
            {/* Public */}
            <Route path="/login" element={<LoginPage config={loginConfig} />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            {/* Protected — admin only */}
            <Route
              path="/"
              element={
                <ProtectedRoute redirectTo="/login" role="admin">
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index                   element={<DashboardPage />} />
              <Route path="incidents"        element={<IncidentsPage />} />
              <Route path="incidents/:id"    element={<IncidentDetailPage />} />
              <Route path="users"            element={<UsersPage />} />
              <Route path="technicians"      element={<TechniciansPage />} />
              <Route path="assignments"      element={<AssignmentsPage />} />
              <Route path="map"              element={<MapPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
      <Toaster position="top-right"
        toastOptions={{
          style: { borderRadius: "12px", background: "#1f2937", color: "#f9fafb", fontSize: "14px" },
        }}
      />
    </QueryClientProvider>
  );
}
