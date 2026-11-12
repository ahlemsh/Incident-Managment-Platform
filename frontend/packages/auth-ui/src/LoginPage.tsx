import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { authApi } from "@smartcity/api-client";
import toast from "react-hot-toast";

export interface LoginPageConfig {
  /** Gradient "from" color (ex: from-blue-700) */
  accentFrom: string;
  /** Gradient "to" color (ex: to-indigo-700) */
  accentTo: string;
  /** App name (Smart City) */
  appName: string;
  /** App tagline (ex: "Citoyen", "Technicien", "Administration") */
  appTagline: string;
  /** Hero description */
  appDescription: string;
  /** Logo URL (optional, falls back to emoji if not provided) */
  logoUrl?: string;
  /** Fallback emoji if no logo */
  fallbackEmoji?: string;
  /** Show Google OAuth button */
  showGoogle: boolean;
  /** Show "Créer un compte" link */
  showRegister: boolean;
  /** Show "Mot de passe oublié ?" link */
  showForgot: boolean;
  /** Redirect after login */
  redirectTo: string;
  /** Features list */
  features: Array<{ icon: string; text: string }>;
}

const EyeIcon = ({ open }: { open: boolean }) =>
  open ? (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
    </svg>
  ) : (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
    </svg>
  );

const GoogleIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
  </svg>
);

export function LoginPage({ config }: { config: LoginPageConfig }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? config.redirectTo;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [needsVerification, setNeedsVerification] = useState(false);

  function validate(): boolean {
    const e: typeof errors = {};
    if (!email) e.email = "L'email est requis.";
    else if (!/\S+@\S+\.\S+/.test(email)) e.email = "Email invalide.";
    if (!password) e.password = "Le mot de passe est requis.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setIsLoading(true);
    setNeedsVerification(false);
    try {
      await login({ email, password });
      toast.success("Connexion réussie !");
      navigate(from, { replace: true });
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string }; headers?: Record<string, string>; status?: number } };
      const detail = axiosErr?.response?.data?.detail ?? "Erreur de connexion.";
      if (axiosErr?.response?.headers?.["x-verify-email"] === "required") {
        setNeedsVerification(true);
      } else if (axiosErr?.response?.status === 403 && detail.includes("rôle")) {
        toast.error("Accès refusé — vous n'avez pas le bon rôle.");
      } else {
        toast.error(detail);
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleLogin() {
    try {
      const { url } = await authApi.getGoogleAuthUrl();
      window.location.href = url;
    } catch {
      toast.error("Google OAuth non disponible.");
    }
  }

  async function handleResendVerification() {
    try {
      await authApi.resendVerification({ email });
      toast.success("Email de vérification renvoyé !");
    } catch {
      toast.error("Impossible de renvoyer l'email.");
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* ── Left panel — illustration ──────────────────────────────────── */}
      <div className={`hidden lg:flex lg:w-1/2 relative bg-gradient-to-br ${config.accentFrom} ${config.accentTo} flex-col items-center justify-center p-12 overflow-hidden`}>
        {/* Background circles */}
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-white/5 rounded-full" />
        <div className="absolute -bottom-20 -right-20 w-80 h-80 bg-white/5 rounded-full" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-white/3 rounded-full" />

        <div className="relative z-10 text-center text-white max-w-sm">
          {config.logoUrl ? (
            <img 
              src={config.logoUrl} 
              alt={config.appName}
              className="w-24 h-24 mx-auto mb-6 drop-shadow-lg"
            />
          ) : (
            <div className="text-6xl mb-6">{config.fallbackEmoji || "🏙️"}</div>
          )}
          <h1 className="text-4xl font-bold tracking-tight mb-4">{config.appName}</h1>
          <p className="text-blue-100 text-lg leading-relaxed mb-8">
            {config.appDescription}
          </p>
          <div className="flex flex-col gap-3 text-left">
            {config.features.map(({ icon, text }) => (
              <div key={text} className="flex items-center gap-3 bg-white/10 rounded-xl px-4 py-3">
                <span className="text-xl">{icon}</span>
                <span className="text-sm text-blue-100">{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right panel — form ─────────────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 bg-white">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden text-center mb-8">
            {config.logoUrl ? (
              <img 
                src={config.logoUrl} 
                alt={config.appName}
                className="w-16 h-16 mx-auto"
              />
            ) : (
              <span className="text-4xl">{config.fallbackEmoji || "🏙️"}</span>
            )}
            <h1 className="text-2xl font-bold text-gray-900 mt-3">{config.appName}</h1>
            <p className="text-sm text-gray-500 mt-1">{config.appTagline}</p>
          </div>

          <div className="mb-8">
            <h2 className="text-3xl font-bold text-gray-900">Bon retour 👋</h2>
            <p className="mt-2 text-gray-500">{config.appTagline}</p>
          </div>

          {/* Email not verified banner */}
          {needsVerification && (
            <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 p-4">
              <p className="text-sm font-medium text-amber-800">
                ✉️ Votre email n'est pas encore vérifié.
              </p>
              <p className="text-xs text-amber-700 mt-1">
                Consultez votre boîte mail ou{" "}
                <button
                  onClick={handleResendVerification}
                  className="underline font-medium hover:text-amber-900"
                >
                  renvoyez l'email de vérification
                </button>
                .
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
                Adresse email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                }}
                className={`w-full px-4 py-3 rounded-xl border text-sm transition-colors outline-none
                  focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500
                  ${errors.email ? "border-red-400 bg-red-50" : "border-gray-300 bg-white"}`}
                placeholder="vous@exemple.com"
                aria-describedby={errors.email ? "email-error" : undefined}
                aria-invalid={!!errors.email}
              />
              {errors.email && (
                <p id="email-error" className="mt-1 text-xs text-red-600">{errors.email}</p>
              )}
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                  Mot de passe
                </label>
                {config.showForgot && (
                  <Link
                    to="/forgot-password"
                    className="text-xs text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    Mot de passe oublié ?
                  </Link>
                )}
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                  }}
                  className={`w-full px-4 py-3 pr-12 rounded-xl border text-sm transition-colors outline-none
                    focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500
                    ${errors.password ? "border-red-400 bg-red-50" : "border-gray-300 bg-white"}`}
                  placeholder="••••••••"
                  aria-describedby={errors.password ? "password-error" : undefined}
                  aria-invalid={!!errors.password}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>
              {errors.password && (
                <p id="password-error" className="mt-1 text-xs text-red-600">{errors.password}</p>
              )}
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300
                text-white font-semibold rounded-xl transition-all duration-200
                focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
                disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                  </svg>
                  Connexion en cours…
                </>
              ) : (
                "Se connecter"
              )}
            </button>
          </form>

          {/* Divider + Google (if enabled) */}
          {config.showGoogle && (
            <>
              <div className="my-6 flex items-center gap-4">
                <div className="flex-1 h-px bg-gray-200" />
                <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">ou</span>
                <div className="flex-1 h-px bg-gray-200" />
              </div>

              <button
                onClick={handleGoogleLogin}
                className="w-full flex items-center justify-center gap-3 py-3 px-6
                  border border-gray-300 rounded-xl bg-white hover:bg-gray-50
                  text-sm font-medium text-gray-700 transition-all duration-200
                  focus:outline-none focus:ring-2 focus:ring-gray-300"
              >
                <GoogleIcon />
                Continuer avec Google
              </button>
            </>
          )}

          {/* Register link (if enabled) */}
          {config.showRegister && (
            <p className="mt-8 text-center text-sm text-gray-500">
              Pas encore de compte ?{" "}
              <Link to="/register" className="text-blue-600 font-medium hover:underline">
                Créer un compte
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
