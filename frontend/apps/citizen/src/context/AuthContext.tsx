import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { authApi, setAuthToken } from "@smartcity/api-client";
import type { AuthUser, LoginRequest, RegisterRequest, TokenResponse } from "@smartcity/types";

// ── Types ──────────────────────────────────────────────────────────────────

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (data: LoginRequest) => Promise<TokenResponse>;
  register: (data: RegisterRequest) => Promise<{ message: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

// ── Context ────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

// ── Storage helpers ────────────────────────────────────────────────────────

function saveTokens(tokens: TokenResponse): void {
  localStorage.setItem("access_token", tokens.access_token);
  localStorage.setItem("refresh_token", tokens.refresh_token);
  setAuthToken(tokens.access_token);
}

function clearTokens(): void {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  setAuthToken(null);
}

function getStoredAccessToken(): string | null {
  return localStorage.getItem("access_token");
}

function getStoredRefreshToken(): string | null {
  return localStorage.getItem("refresh_token");
}

// ── Provider ───────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const initialized = useRef(false);

  // Re-hydrate session on mount
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const token = getStoredAccessToken();
    if (token) {
      setAuthToken(token);
      authApi
        .me()
        .then(setUser)
        .catch(() => {
          // Token likely expired — try refresh
          const rt = getStoredRefreshToken();
          if (!rt) {
            clearTokens();
            return;
          }
          return authApi
            .refresh({ refresh_token: rt })
            .then((tokens) => {
              saveTokens(tokens);
              return authApi.me();
            })
            .then(setUser)
            .catch(() => clearTokens());
        })
        .finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, []);

  // Listen for forced logout from the axios interceptor
  useEffect(() => {
    const handler = () => {
      setUser(null);
    };
    window.addEventListener("auth:logout", handler);
    return () => window.removeEventListener("auth:logout", handler);
  }, []);

  const login = useCallback(async (data: LoginRequest): Promise<TokenResponse> => {
    const tokens = await authApi.login(data);
    saveTokens(tokens);
    const me = await authApi.me();
    setUser(me);
    return tokens;
  }, []);

  const register = useCallback(async (data: RegisterRequest) => {
    return authApi.register(data);
  }, []);

  const logout = useCallback(async () => {
    const rt = getStoredRefreshToken();
    if (rt) {
      try {
        await authApi.logout({ refresh_token: rt });
      } catch {
        // Ignore — clear locally regardless
      }
    }
    clearTokens();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const me = await authApi.me();
      setUser(me);
    } catch {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
