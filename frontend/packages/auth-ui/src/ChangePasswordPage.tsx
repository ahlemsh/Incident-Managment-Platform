import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "@smartcity/api-client";
import { useAuth } from "./AuthContext";
import toast from "react-hot-toast";

function getStrength(pwd: string): "empty" | "weak" | "medium" | "strong" {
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

const strengthConfig = {
  empty:  { label: "",       color: "bg-gray-200",   bars: 0 },
  weak:   { label: "Faible", color: "bg-red-500",    bars: 1 },
  medium: { label: "Moyen",  color: "bg-yellow-500", bars: 2 },
  strong: { label: "Fort",   color: "bg-green-500",  bars: 3 },
};

export function ChangePasswordPage({
  title = "Changez votre mot de passe",
  subtitle = "Pour des raisons de sécurité, vous devez définir un nouveau mot de passe.",
  isMandatory = false,
}: {
  title?: string;
  subtitle?: string;
  isMandatory?: boolean;
}) {
  const navigate      = useNavigate();
  const { refreshUser, logout } = useAuth();

  const [current, setCurrent]       = useState("");
  const [newPwd, setNewPwd]         = useState("");
  const [confirm, setConfirm]       = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew]       = useState(false);
  const [isLoading, setIsLoading]   = useState(false);
  const [error, setError]           = useState("");

  const strength = getStrength(newPwd);
  const { label, color, bars } = strengthConfig[strength];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!current) { setError("Le mot de passe actuel est requis."); return; }
    if (newPwd.length < 8) { setError("Le nouveau mot de passe doit faire 8 caractères minimum."); return; }
    if (newPwd !== confirm) { setError("Les mots de passe ne correspondent pas."); return; }
    if (newPwd === current) { setError("Le nouveau mot de passe doit être différent de l'actuel."); return; }

    setIsLoading(true);
    try {
      await apiClient.post("/v1/auth/change-password", {
        current_password: current,
        new_password: newPwd,
      });
      toast.success("Mot de passe changé avec succès !");
      await refreshUser();
      navigate("/", { replace: true });
    } catch (err: any) {
      setError(err?.response?.data?.detail ?? "Erreur lors du changement de mot de passe.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-50 px-6 py-12">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-10">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
            </svg>
          </div>
          {isMandatory && (
            <div className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-700
              text-xs font-semibold px-3 py-1 rounded-full mb-3">
              ⚠️ Action requise
            </div>
          )}
          <h2 className="text-2xl font-bold text-gray-900">{title}</h2>
          <p className="mt-2 text-gray-500 text-sm leading-relaxed">{subtitle}</p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Current password */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Mot de passe actuel
            </label>
            <div className="relative">
              <input
                type={showCurrent ? "text" : "password"}
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                className="w-full px-4 py-3 pr-12 rounded-xl border border-gray-300 text-sm
                  outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                placeholder="Votre mot de passe actuel"
              />
              <button type="button" onClick={() => setShowCurrent(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                {showCurrent ? "🙈" : "👁️"}
              </button>
            </div>
          </div>

          {/* New password */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Nouveau mot de passe
            </label>
            <div className="relative">
              <input
                type={showNew ? "text" : "password"}
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                className="w-full px-4 py-3 pr-12 rounded-xl border border-gray-300 text-sm
                  outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                placeholder="8 caractères minimum"
              />
              <button type="button" onClick={() => setShowNew(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                {showNew ? "🙈" : "👁️"}
              </button>
            </div>
            {/* Strength indicator */}
            {newPwd && (
              <div className="mt-2">
                <div className="flex gap-1.5">
                  {[1, 2, 3].map((i) => (
                    <div key={i}
                      className={`h-1.5 flex-1 rounded-full transition-all ${i <= bars ? color : "bg-gray-200"}`}
                    />
                  ))}
                </div>
                {label && (
                  <p className={`mt-1 text-xs font-medium ${
                    strength === "weak" ? "text-red-600" :
                    strength === "medium" ? "text-yellow-600" : "text-green-600"
                  }`}>
                    Force : {label}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Confirm */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Confirmer le nouveau mot de passe
            </label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm
                outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              placeholder="Répétez le nouveau mot de passe"
            />
            {confirm && newPwd === confirm && (
              <p className="mt-1 text-xs text-green-600">✓ Les mots de passe correspondent</p>
            )}
          </div>

          <button type="submit" disabled={isLoading}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300
              text-white font-semibold rounded-xl transition-all mt-2
              flex items-center justify-center gap-2">
            {isLoading ? (
              <>
                <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                </svg>
                Enregistrement…
              </>
            ) : "Changer le mot de passe"}
          </button>
        </form>

        {/* Logout option if mandatory */}
        {isMandatory && (
          <button
            onClick={async () => { await logout(); navigate("/login", { replace: true }); }}
            className="w-full mt-3 py-2 text-sm text-gray-400 hover:text-gray-600 transition-colors"
          >
            Se déconnecter
          </button>
        )}
      </div>
    </div>
  );
}
