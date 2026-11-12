
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { AuthProvider, LoginPage, ProtectedRoute } from "@smartcity/auth-ui";
import Layout from "./components/Layout";

import GoogleSuccessPage from "./pages/auth/GoogleSuccessPage";
import WelcomePage from "./pages/WelcomePage";
import RegisterPage from "./pages/auth/RegisterPage";
import VerifyEmailPage from "./pages/auth/VerifyEmailPage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";
import DashboardPage from "./pages/DashboardPage";
import IncidentsPage from "./pages/IncidentsPage";
import NewIncidentPage from "./pages/NewIncidentPage";
import IncidentDetailPage from "./pages/IncidentDetailPage";
import MapPage from "./pages/MapPage";
import NotificationsPage from "./pages/NotificationsPage";
import ProfilePage from "./pages/ProfilePage";
import logoUrl from "/logo-smartcity.png";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

const loginConfig = {
  accentFrom: "from-blue-700",
  accentTo:   "to-indigo-700",
  appName:    "Smart City",
  appTagline: "Connectez-vous à votre compte citoyen",
  appDescription: "Plateforme collaborative de gestion des incidents urbains. Signalez, suivez et résolvez les problèmes de votre ville.",
  logoUrl,
  fallbackEmoji: "🏙️",
  showGoogle: true,
  showRegister: true,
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
      <BrowserRouter basename="/citizen">
        <AuthProvider>
          <Routes>
            {/* Public */}
            <Route path="/welcome"              element={<WelcomePage />} />
            <Route path="/login"                element={<LoginPage config={loginConfig} />} />
            <Route path="/register"             element={<RegisterPage />} />
            <Route path="/verify-email"         element={<VerifyEmailPage />} />
            <Route path="/forgot-password"      element={<ForgotPasswordPage />} />
            <Route path="/reset-password"       element={<ResetPasswordPage />} />
            <Route path="/auth/google/success"  element={<GoogleSuccessPage />} />

            {/* Protected */}
            <Route
              path="/"
              element={
                <ProtectedRoute redirectTo="/login">
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index                   element={<DashboardPage />} />
              <Route path="incidents"        element={<IncidentsPage />} />
              <Route path="incidents/new"    element={<NewIncidentPage />} />
              <Route path="incidents/:id"    element={<IncidentDetailPage />} />
              <Route path="map"              element={<MapPage />} />
              <Route path="notifications"    element={<NotificationsPage />} />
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
