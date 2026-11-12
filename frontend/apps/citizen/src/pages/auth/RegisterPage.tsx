import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@smartcity/auth-ui";
import { authApi } from "@smartcity/api-client";
import toast from "react-hot-toast";

// ── Password strength ──────────────────────────────────────────────────────

type Strength = "empty" | "weak" | "medium" | "strong";

function getStrength(pwd: string): Strength {
  if (!pwd) return "empty";
  let score = 0;
  if (pwd.length >= 8) score++;
  if (pwd.length >= 12) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  if (score <= 2) return "weak";
  if (score === 3) return "medium";
  return "strong";
}

const strengthConfig: Record<Strength, { label: string; color: string; bars: number }> = {
  empty:  { label: "",        color: "bg-gray-200",  bars: 0 },
  weak:   { label: "Faible",  color: "bg-red-500",   bars: 1 },
  medium: { label: "Moyen",   color: "bg-yellow-500", bars: 2 },
  strong: { label: "Fort",    color: "bg-green-500", bars: 3 },
};

function PasswordStrength({ password }: { password: string }) {
  const strength = getStrength(password);
  const { label, color, bars } = strengthConfig[strength];
  if (!password) return null;
  return (
    <div className="mt-2">
      <div className="flex gap-1.5">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
              i <= bars ? color : "bg-gray-200"
            }`}
          />
        ))}
      </div>
      {label && (
        <p className={`mt-1 text-xs font-medium ${
          strength === "weak" ? "text-red-600" :
          strength === "medium" ? "text-yellow-600" : "text-green-600"
        }`}>
          Force du mot de passe : {label}
        </p>
      )}
    </div>
  );
}

// ── Icons ──────────────────────────────────────────────────────────────────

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

// ── Component ──────────────────────────────────────────────────────────────

export default function RegisterPage() {
  const { register } = useAuth();

  const [form, setForm] = useState({
    first_name: "", last_name: "", email: "", password: "", confirm: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Partial<typeof form>>({});
  const [registered, setRegistered] = useState(false);

  function set(field: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm((p) => ({ ...p, [field]: e.target.value }));
      if (errors[field]) setErrors((p) => ({ ...p, [field]: undefined }));
    };
  }

  function validate(): boolean {
    const e: Partial<typeof form> = {};
    if (!form.first_name.trim()) e.first_name = "Prénom requis.";
    if (!form.last_name.trim()) e.last_name = "Nom requis.";
    if (!form.email) e.email = "Email requis.";
    else if (!/\S+@\S+\.\S+/.test(form.email)) e.email = "Email invalide.";
    if (!form.password) e.password = "Mot de passe requis.";
    else if (form.password.length < 8) e.password = "8 caractères minimum.";
    if (form.password !== form.confirm) e.confirm = "Les mots de passe ne correspondent pas.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setIsLoading(true);
    try {
      await register({
        email: form.email,
        password: form.password,
        first_name: form.first_name,
        last_name: form.last_name,
      });
      setRegistered(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? "Erreur lors de l'inscription.");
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

  // ── Success state ──────────────────────────────────────────────────────
  if (registered) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-50 px-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-10 text-center">
          <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-10 h-10 text-blue-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Vérifiez votre email ✉️</h2>
          <p className="text-gray-500 mb-2">
            Nous avons envoyé un lien d'activation à :
          </p>
          <p className="text-blue-600 font-semibold text-lg mb-6">{form.email}</p>
          <p className="text-sm text-gray-400 mb-8">
            Cliquez sur le lien dans l'email pour activer votre compte.
            Le lien expire dans 24 heures.
          </p>
          <button
            onClick={async () => {
              try {
                await authApi.resendVerification({ email: form.email });
                toast.success("Email renvoyé !");
              } catch {
                toast.error("Impossible de renvoyer l'email.");
              }
            }}
            className="w-full py-3 border border-blue-200 text-blue-600 rounded-xl hover:bg-blue-50 text-sm font-medium transition-colors"
          >
            Renvoyer l'email
          </button>
          <p className="mt-4 text-sm text-gray-500">
            Vous avez déjà vérifié ?{" "}
            <Link to="/login" className="text-blue-600 font-medium hover:underline">
              Se connecter
            </Link>
          </p>
        </div>
      </div>
    );
  }

  // ── Form ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-indigo-700 via-blue-600 to-blue-500 flex-col items-center justify-center p-12 relative overflow-hidden">
        <div className="absolute -top-32 -right-32 w-96 h-96 bg-white/5 rounded-full" />
        <div className="absolute -bottom-20 -left-20 w-80 h-80 bg-white/5 rounded-full" />
        <div className="relative z-10 text-center text-white max-w-sm">
          <div className="text-6xl mb-6">🌆</div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Rejoignez-nous</h1>
          <p className="text-blue-100 text-lg leading-relaxed mb-8">
            Créez votre compte citoyen et participez à l'amélioration de votre ville.
          </p>
          <div className="grid grid-cols-2 gap-4 text-sm">
            {[
              { icon: "🆓", label: "100% gratuit" },
              { icon: "🔒", label: "Données sécurisées" },
              { icon: "⚡", label: "Inscription rapide" },
              { icon: "🌍", label: "Impact local" },
            ].map(({ icon, label }) => (
              <div key={label} className="bg-white/10 rounded-xl px-4 py-3 flex items-center gap-2">
                <span className="text-xl">{icon}</span>
                <span className="text-blue-100">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 bg-white overflow-y-auto">
        <div className="w-full max-w-md">
          <div className="lg:hidden text-center mb-8">
            <span className="text-4xl">🏙️</span>
            <h1 className="text-2xl font-bold text-gray-900 mt-2">Smart City</h1>
          </div>

          <div className="mb-8">
            <h2 className="text-3xl font-bold text-gray-900">Créer un compte</h2>
            <p className="mt-2 text-gray-500">Rejoignez la communauté Smart City.</p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Name row */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Prénom</label>
                <input
                  type="text" autoComplete="given-name"
                  value={form.first_name} onChange={set("first_name")}
                  className={`w-full px-4 py-3 rounded-xl border text-sm outline-none transition-colors
                    focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500
                    ${errors.first_name ? "border-red-400 bg-red-50" : "border-gray-300"}`}
                  placeholder="Jean"
                />
                {errors.first_name && <p className="mt-1 text-xs text-red-600">{errors.first_name}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Nom</label>
                <input
                  type="text" autoComplete="family-name"
                  value={form.last_name} onChange={set("last_name")}
                  className={`w-full px-4 py-3 rounded-xl border text-sm outline-none transition-colors
                    focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500
                    ${errors.last_name ? "border-red-400 bg-red-50" : "border-gray-300"}`}
                  placeholder="Dupont"
                />
                {errors.last_name && <p className="mt-1 text-xs text-red-600">{errors.last_name}</p>}
              </div>
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Adresse email</label>
              <input
                type="email" autoComplete="email"
                value={form.email} onChange={set("email")}
                className={`w-full px-4 py-3 rounded-xl border text-sm outline-none transition-colors
                  focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500
                  ${errors.email ? "border-red-400 bg-red-50" : "border-gray-300"}`}
                placeholder="vous@exemple.com"
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Mot de passe</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"} autoComplete="new-password"
                  value={form.password} onChange={set("password")}
                  className={`w-full px-4 py-3 pr-12 rounded-xl border text-sm outline-none transition-colors
                    focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500
                    ${errors.password ? "border-red-400 bg-red-50" : "border-gray-300"}`}
                  placeholder="8 caractères minimum"
                />
                <button type="button" onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <EyeIcon open={showPassword} />
                </button>
              </div>
              <PasswordStrength password={form.password} />
              {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
            </div>

            {/* Confirm */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Confirmer le mot de passe</label>
              <div className="relative">
                <input
                  type={showConfirm ? "text" : "password"} autoComplete="new-password"
                  value={form.confirm} onChange={set("confirm")}
                  className={`w-full px-4 py-3 pr-12 rounded-xl border text-sm outline-none transition-colors
                    focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500
                    ${errors.confirm ? "border-red-400 bg-red-50" : "border-gray-300"}`}
                  placeholder="Répétez le mot de passe"
                />
                <button type="button" onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <EyeIcon open={showConfirm} />
                </button>
              </div>
              {errors.confirm && <p className="mt-1 text-xs text-red-600">{errors.confirm}</p>}
              {form.confirm && form.password === form.confirm && !errors.confirm && (
                <p className="mt-1 text-xs text-green-600 flex items-center gap-1">
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/>
                  </svg>
                  Les mots de passe correspondent
                </p>
              )}
            </div>

            <button
              type="submit" disabled={isLoading}
              className="w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300
                text-white font-semibold rounded-xl transition-all duration-200 mt-2
                focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
                disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                  </svg>
                  Création en cours…
                </>
              ) : "Créer mon compte"}
            </button>
          </form>

          <div className="my-6 flex items-center gap-4">
            <div className="flex-1 h-px bg-gray-200" />
            <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">ou</span>
            <div className="flex-1 h-px bg-gray-200" />
          </div>

          <button
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-3 py-3 px-6
              border border-gray-300 rounded-xl bg-white hover:bg-gray-50
              text-sm font-medium text-gray-700 transition-all duration-200"
          >
            <GoogleIcon />
            Continuer avec Google
          </button>

          <p className="mt-8 text-center text-sm text-gray-500">
            Déjà un compte ?{" "}
            <Link to="/login" className="text-blue-600 font-medium hover:underline">
              Se connecter
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
