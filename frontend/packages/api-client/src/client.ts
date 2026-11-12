import axios, { AxiosError } from "axios";

const _apiUrl = (import.meta as any).env?.VITE_API_URL ?? "";
// In Docker (nginx): VITE_API_URL=/api → baseURL=/api → nginx proxies /api/ to api-gateway
// In dev (Vite proxy): VITE_API_URL=/api → baseURL=/api → Vite proxies /api/* to localhost:8000
const BASE_URL = _apiUrl || "/api";

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 15_000,
});

// ── Token management ───────────────────────────────────────────────────────

export function setAuthToken(token: string | null): void {
  if (token) {
    apiClient.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete apiClient.defaults.headers.common["Authorization"];
  }
}

// ── 401 interceptor — auto-refresh then retry once ─────────────────────────

let _refreshing = false;
let _pendingQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

function _flushQueue(token: string | null, error: unknown = null) {
  _pendingQueue.forEach(({ resolve, reject }) =>
    token ? resolve(token) : reject(error)
  );
  _pendingQueue = [];
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as any;

    // Only handle 401s that haven't been retried yet
    if (error.response?.status !== 401 || original._retry) {
      return Promise.reject(error);
    }

    // Skip auth endpoints themselves to avoid infinite loops
    if (original.url?.includes("/v1/auth/")) {
      return Promise.reject(error);
    }

    original._retry = true;

    // If a refresh is already in progress, queue this request
    if (_refreshing) {
      return new Promise((resolve, reject) => {
        _pendingQueue.push({
          resolve: (token) => {
            original.headers["Authorization"] = `Bearer ${token}`;
            resolve(apiClient(original));
          },
          reject,
        });
      });
    }

    _refreshing = true;

    try {
      const stored = localStorage.getItem("refresh_token");
      if (!stored) throw new Error("No refresh token");

      // Dynamic import to avoid circular dependency
      const { authApi } = await import("./auth");
      const tokens = await authApi.refresh({ refresh_token: stored });

      // Persist new tokens
      localStorage.setItem("access_token", tokens.access_token);
      localStorage.setItem("refresh_token", tokens.refresh_token);
      setAuthToken(tokens.access_token);

      _flushQueue(tokens.access_token);

      original.headers["Authorization"] = `Bearer ${tokens.access_token}`;
      return apiClient(original);
    } catch (refreshError) {
      _flushQueue(null, refreshError);
      // Clear storage and redirect to login
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      setAuthToken(null);
      window.dispatchEvent(new CustomEvent("auth:logout"));
      return Promise.reject(refreshError);
    } finally {
      _refreshing = false;
    }
  }
);
