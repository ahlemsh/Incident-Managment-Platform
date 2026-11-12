import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { AuthProvider, LoginPage, ProtectedRoute, ChangePasswordPage, ForgotPasswordPage } from "@smartcity/auth-ui";

import Layout from "./components/Layout";
import DashboardPage from "./pages/DashboardPage";
import AssignmentsPage from "./pages/AssignmentsPage";
import AssignmentDetailPage from "./pages/AssignmentDetailPage";
import MapPage from "./pages/MapPage";
import ProfilePage from "./pages/ProfilePage";
import logoUrl from "/logo-smartcity.png";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000 } },
});

// Config Login pour technicien
const loginConfig = {
  accentFrom: "from-blue-700",
  accentTo:   "to-indigo-700",
  appName:    "Smart City",
  appTagline: "Connectez-vous à votre espace technicien",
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
      <BrowserRouter basename="/technician">
        <AuthProvider>
          <Routes>
            {/* Public */}
            <Route path="/login" element={<LoginPage config={loginConfig} />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            {/* Change password — accessible même si mustChangePassword=true */}
            <Route
              path="/change-password"
              element={
                <ProtectedRoute redirectTo="/login">
                  <ChangePasswordPage
                    title="Définissez votre mot de passe"
                    subtitle="C'est votre première connexion. Veuillez définir un mot de passe personnel sécurisé."
                    isMandatory={true}
                  />
                </ProtectedRoute>
              }
            />

            {/* Protected */}
            <Route
              path="/"
              element={
                <ProtectedRoute redirectTo="/login" role="technician">
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index                   element={<DashboardPage />} />
              <Route path="assignments"      element={<AssignmentsPage />} />
              <Route path="assignments/:id"  element={<AssignmentDetailPage />} />
              <Route path="map"              element={<MapPage />} />
              <Route path="profile"          element={<ProfilePage />} />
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
