import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { authApi, apiClient } from "@smartcity/api-client";
import toast from "react-hot-toast";

type State = "waiting" | "loading" | "success" | "error" | "expired";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [state, setState] = useState<State>("waiting");
  const [resendEmail, setResendEmail] = useState("");
  const [resending, setResending] = useState(false);

  // Ne pas vérifier automatiquement — attendre le clic du bouton
  // Cela évite que Gmail pré-visite le lien et consomme le token

  async function handleConfirm() {
    if (!token) { setState("error"); return; }
    setState("loading");
    try {
      await apiClient.post(`/v1/auth/verify-email?token=${token}`);
      setState("success");
    } catch (err: any) {
      const detail: string = err?.response?.data?.detail ?? "";
      setState(detail.includes("expiré") ? "expired" : "error");
    }
  }

  async function handleResend() {
    if (!resendEmail) { toast.error("Entrez votre adresse email."); return; }
    setResending(true);
    try {
      await authApi.resendVerification({ email: resendEmail });
      toast.success("Email renvoyé ! Vérifiez votre boîte mail.");
    } catch {
      toast.error("Impossible de renvoyer l'email.");
    } finally {
      setResending(false);
    }
  }

  // ── Waiting — show confirm button ──────────────────────────────────────
  if (state === "waiting") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-50 px-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-10 text-center">
          <div className="w-24 h-24 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-12 h-12 text-blue-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Vérifiez votre email</h2>
          <p className="text-gray-500 mb-8">
            Cliquez sur le bouton ci-dessous pour confirmer votre adresse email et activer votre compte.
          </p>
          {token ? (
            <button
              onClick={handleConfirm}
              className="w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white
                font-semibold rounded-xl transition-all"
            >
              ✓ Confirmer mon adresse email
            </button>
          ) : (
            <p className="text-red-500 text-sm">Token manquant dans le lien.</p>
          )}
          <p className="mt-4 text-sm text-gray-400">
            <Link to="/login" className="text-blue-600 hover:underline">Retour à la connexion</Link>
          </p>
        </div>
      </div>
    );
  }

  if (state === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-50">
        <div className="text-center">
          <svg className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
          </svg>
          <p className="text-gray-600 font-medium">Vérification en cours…</p>
        </div>
      </div>
    );
  }

  if (state === "success") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-50 px-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-10 text-center">
          <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-12 h-12 text-green-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <div className="inline-flex items-center gap-2 bg-green-100 text-green-700 text-xs font-semibold px-3 py-1 rounded-full mb-4">
            <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
            Compte activé
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Email vérifié ! ✓</h2>
          <p className="text-gray-500 mb-8">
            Votre compte Smart City est maintenant actif.
            Vous pouvez vous connecter et commencer à signaler des incidents.
          </p>
          <Link
            to="/login"
            className="block w-full py-3 px-6 bg-green-600 hover:bg-green-700 text-white
              font-semibold rounded-xl transition-all text-center"
          >
            Continuer vers la connexion
          </Link>
        </div>
      </div>
    );
  }

  if (state === "expired") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-amber-50 to-orange-50 px-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-10 text-center">
          <div className="w-24 h-24 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-12 h-12 text-amber-500" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Lien expiré</h2>
          <p className="text-gray-500 mb-8">
            Ce lien de vérification a expiré (validité 24h).
            Entrez votre email pour recevoir un nouveau lien.
          </p>
          <div className="space-y-3">
            <input
              type="email"
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-xl text-sm outline-none
                focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              placeholder="votre@email.com"
            />
            <button
              onClick={handleResend}
              disabled={resending}
              className="w-full py-3 px-6 bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300
                text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2"
            >
              {resending ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                  </svg>
                  Envoi en cours…
                </>
              ) : "Envoyer un nouveau lien"}
            </button>
          </div>
          <p className="mt-4 text-sm text-gray-400">
            <Link to="/login" className="text-blue-600 hover:underline">Retour à la connexion</Link>
          </p>
        </div>
      </div>
    );
  }

  // Error state
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-50 to-rose-50 px-6">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-10 text-center">
        <div className="w-24 h-24 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <svg className="w-12 h-12 text-red-500" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Lien invalide</h2>
        <p className="text-gray-500 mb-8">
          Ce lien de vérification est invalide ou a déjà été utilisé.
        </p>
        <div className="space-y-3">
          <input
            type="email"
            value={resendEmail}
            onChange={(e) => setResendEmail(e.target.value)}
            className="w-full px-4 py-3 border border-gray-300 rounded-xl text-sm outline-none
              focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
            placeholder="votre@email.com"
          />
          <button
            onClick={handleResend} disabled={resending}
            className="w-full py-3 px-6 bg-red-500 hover:bg-red-600 disabled:bg-red-300
              text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2"
          >
            {resending ? "Envoi en cours…" : "Demander un nouveau lien"}
          </button>
        </div>
        <p className="mt-4 text-sm text-gray-400">
          <Link to="/login" className="text-blue-600 hover:underline">Retour à la connexion</Link>
        </p>
      </div>
    </div>
  );
}
