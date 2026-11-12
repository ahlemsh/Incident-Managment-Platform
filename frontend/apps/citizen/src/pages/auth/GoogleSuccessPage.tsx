import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { setAuthToken } from "@smartcity/api-client";
import { Spinner } from "@smartcity/ui";
import toast from "react-hot-toast";

/**
 * Landing page after Google OAuth callback.
 * The backend redirects here with tokens in query params:
 *   /citizen/auth/google/success?access_token=...&refresh_token=...
 *
 * This page:
 *   1. Reads the tokens from the URL
 *   2. Stores them in localStorage
 *   3. Sets the axios auth header
 *   4. Cleans the URL (removes tokens from browser history)
 *   5. Redirects to the dashboard
 */
export default function GoogleSuccessPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const accessToken  = params.get("access_token");
    const refreshToken = params.get("refresh_token");

    if (!accessToken || !refreshToken) {
      toast.error("Authentification Google échouée.");
      navigate("/login", { replace: true });
      return;
    }

    // Persist tokens
    localStorage.setItem("access_token",  accessToken);
    localStorage.setItem("refresh_token", refreshToken);
    setAuthToken(accessToken);

    toast.success("Connecté avec Google !");

    // Replace current history entry so back button doesn't re-expose tokens
    navigate("/", { replace: true });
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-50">
      <div className="text-center">
        <Spinner size="lg" />
        <p className="mt-4 text-gray-600 font-medium">Connexion avec Google…</p>
        <p className="text-gray-400 text-sm mt-1">Redirection en cours</p>
      </div>
    </div>
  );
}
