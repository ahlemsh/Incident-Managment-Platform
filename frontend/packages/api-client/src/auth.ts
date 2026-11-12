import type {
  AuthUser,
  ForgotPasswordRequest,
  GoogleAuthURL,
  LoginRequest,
  MessageResponse,
  RefreshRequest,
  RegisterRequest,
  ResetPasswordRequest,
  TokenResponse,
} from "@smartcity/types";
import { apiClient } from "./client";

const BASE = "/v1/auth";

export const authApi = {
  /** Inscription email + mot de passe */
  register: (data: RegisterRequest) =>
    apiClient.post<MessageResponse>(`${BASE}/register`, data).then((r) => r.data),

  /** Connexion — retourne access + refresh tokens */
  login: (data: LoginRequest) =>
    apiClient.post<TokenResponse>(`${BASE}/login`, data).then((r) => r.data),

  /** Renouveler l'access token via le refresh token */
  refresh: (data: RefreshRequest) =>
    apiClient.post<TokenResponse>(`${BASE}/refresh`, data).then((r) => r.data),

  /** Déconnexion (révoque le refresh token) */
  logout: (data: RefreshRequest) =>
    apiClient.post<MessageResponse>(`${BASE}/logout`, data).then((r) => r.data),

  /** Déconnecter toutes les sessions */
  logoutAll: () =>
    apiClient.post<MessageResponse>(`${BASE}/logout-all`).then((r) => r.data),

  /** Profil de l'utilisateur connecté */
  me: () =>
    apiClient.get<AuthUser>(`${BASE}/me`).then((r) => r.data),

  /** Vérifier l'email via le token du lien */
  verifyEmail: (token: string) =>
    apiClient.get<MessageResponse>(`${BASE}/verify-email`, { params: { token } }).then((r) => r.data),

  /** Renvoyer l'email de vérification */
  resendVerification: (data: ForgotPasswordRequest) =>
    apiClient.post<MessageResponse>(`${BASE}/resend-verification`, data).then((r) => r.data),

  /** Demander la réinitialisation du mot de passe */
  forgotPassword: (data: ForgotPasswordRequest) =>
    apiClient.post<MessageResponse>(`${BASE}/forgot-password`, data).then((r) => r.data),

  /** Réinitialiser le mot de passe */
  resetPassword: (data: ResetPasswordRequest) =>
    apiClient.post<MessageResponse>(`${BASE}/reset-password`, data).then((r) => r.data),

  /** Changer son mot de passe (authentifié) */
  changePassword: (data: { current_password: string; new_password: string }) =>
    apiClient.post<MessageResponse>(`${BASE}/change-password`, data).then((r) => r.data),

  /** Obtenir l'URL d'autorisation Google */
  getGoogleAuthUrl: () =>
    apiClient.get<GoogleAuthURL>(`${BASE}/google`).then((r) => r.data),
};
