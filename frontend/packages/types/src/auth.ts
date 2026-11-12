import type { UUID } from "./common";

// ── Requests ───────────────────────────────────────────────────────────────

export interface RegisterRequest {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  phone?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RefreshRequest {
  refresh_token: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  new_password: string;
}

// ── Responses ──────────────────────────────────────────────────────────────

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number; // seconds
}

export interface AuthUser {
  id: UUID;
  email: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  role: "citizen" | "technician" | "admin";
  is_active: boolean;
  email_verified: boolean;
  auth_provider: "email" | "google";
  avatar_url: string | null;
  created_at: string;
  last_login_at: string | null;
}

export interface MessageResponse {
  message: string;
}

export interface GoogleAuthURL {
  url: string;
}

// ── Local state ────────────────────────────────────────────────────────────

export interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}
