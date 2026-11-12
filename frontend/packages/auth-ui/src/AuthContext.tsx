import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { authApi, setAuthToken } from "@smartcity/api-client";
import type { AuthUser, LoginRequest, RegisterRequest } from "@smartcity/types";

// ── Types ──────────────────────────────────────────────────────────────────

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  mustChangePassword: boolean;
  login: (data: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  register: (data: RegisterRequest) => Promise<{ message: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ── Storage ────────────────────────────────────────────────────────────────

function saveTokens(access: string, refresh: string) {
  localStorage.setItem("access_token", access);
  localStorage.setItem("refresh_token", refresh);
  setAuthToken(access);
}

function clearTokens() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  setAuthToken(null);
}

// ── Inactivity timeout ─────────────────────────────────────────────────────
// Déconnexion automatique après INACTIVITY_MS ms sans interaction utilisateur.
// On écoute mousemove, keydown, click, scroll, touchstart pour reset le timer.

const INACTIVITY_MS = 60 * 60 * 1000; // 1 heure

// ── Provider ───────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser]                           = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading]                 = useState(true);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const initialized                               = useRef(false);
  const inactivityTimer                           = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Rehydrate on mount
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const token = localStorage.getItem("access_token");
    if (!token) { setIsLoading(false); return; }

    setAuthToken(token);
    authApi.me()
      .then((me) => {
        setUser(me);
        setMustChangePassword(!!(me as any).must_change_password);
      })
      .catch(async () => {
        const rt = localStorage.getItem("refresh_token");
        if (!rt) { clearTokens(); setIsLoading(false); return; }
        try {
          const tokens = await authApi.refresh({ refresh_token: rt });
          saveTokens(tokens.access_token, tokens.refresh_token);
          const me = await authApi.me();
          setUser(me);
          setMustChangePassword(!!(me as any).must_change_password);
        } catch {
          clearTokens();
        }
      })
      .finally(() => setIsLoading(false));
  }, []);

  // Forced logout from axios interceptor
  useEffect(() => {
    const h = () => setUser(null);
    window.addEventListener("auth:logout", h);
    return () => window.removeEventListener("auth:logout", h);
  }, []);

  // ── Inactivity timer ────────────────────────────────────────────────────
  // Démarre quand l'utilisateur est connecté, se reset à chaque interaction.
  // Après INACTIVITY_MS ms sans activité → logout automatique.
  const doLogout = useCallback(async () => {
    const rt = localStorage.getItem("refresh_token");
    if (rt) {
      try { await authApi.logout({ refresh_token: rt }); } catch { /* ignore */ }
    }
    clearTokens();
    setUser(null);
    setMustChangePassword(false);
  }, []);

  useEffect(() => {
    if (!user) {
      // Pas connecté : on nettoie le timer s'il tourne encore
      if (inactivityTimer.current) {
        clearTimeout(inactivityTimer.current);
        inactivityTimer.current = null;
      }
      return;
    }

    const resetTimer = () => {
      if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
      inactivityTimer.current = setTimeout(() => {
        doLogout();
      }, INACTIVITY_MS);
    };

    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, resetTimer, { passive: true }));

    // Démarrage du timer dès la connexion
    resetTimer();

    return () => {
      events.forEach((e) => window.removeEventListener(e, resetTimer));
      if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    };
  }, [user, doLogout]);

  const register = useCallback(async (data: RegisterRequest): Promise<{ message: string }> => {
    return authApi.register(data);
  }, []);

  const login = useCallback(async (data: LoginRequest) => {
    const tokens = await authApi.login(data);
    saveTokens(tokens.access_token, tokens.refresh_token);
    const me = await authApi.me();
    setUser(me);
    setMustChangePassword(!!(me as any).must_change_password);
  }, []);

  const logout = doLogout;

  const refreshUser = useCallback(async () => {
    try {
      const me = await authApi.me();
      setUser(me);
      setMustChangePassword(!!(me as any).must_change_password);
    } catch {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{
      user, isAuthenticated: !!user, isLoading,
      mustChangePassword, login, logout, refreshUser, register,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
