import type { UUID } from "./common";

// ── Specializations — matches incident categories ─────────────────────────

export const SPECIALIZATIONS = [
  "Voirie",
  "Éclairage public",
  "Déchets",
  "Espaces verts",
  "Eau",
  "Bruit",
  "Sécurité",
  "Autre",
] as const;

export type Specialization = typeof SPECIALIZATIONS[number];

export const SPECIALIZATION_CONFIG: Record<Specialization, {
  icon: string; color: string; bg: string; border: string;
}> = {
  "Voirie":           { icon: "🚧", color: "text-red-700",     bg: "bg-red-50",     border: "border-red-200" },
  "Éclairage public": { icon: "💡", color: "text-amber-700",   bg: "bg-amber-50",   border: "border-amber-200" },
  "Déchets":          { icon: "🗑️", color: "text-green-700",   bg: "bg-green-50",   border: "border-green-200" },
  "Espaces verts":    { icon: "🌿", color: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200" },
  "Eau":              { icon: "💧", color: "text-blue-700",    bg: "bg-blue-50",    border: "border-blue-200" },
  "Bruit":            { icon: "🔊", color: "text-purple-700",  bg: "bg-purple-50",  border: "border-purple-200" },
  "Sécurité":         { icon: "🛡️", color: "text-rose-700",    bg: "bg-rose-50",    border: "border-rose-200" },
  "Autre":            { icon: "🔧", color: "text-slate-700",   bg: "bg-slate-50",   border: "border-slate-200" },
};

// ── Availability ───────────────────────────────────────────────────────────

export type AvailabilityStatus = "available" | "busy" | "offline";

export interface UserData {
  email: string;
  first_name: string;
  last_name: string;
  phone?: string | null;
}

export interface Technician {
  id: UUID;
  user_id: UUID;
  specialization: Specialization | null;
  availability_status: AvailabilityStatus;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  updated_at: string;
  user?: UserData | null;
}

export interface TechnicianCreate {
  user_id: UUID;
  specialization?: Specialization;
  availability_status?: AvailabilityStatus;
  latitude?: number;
  longitude?: number;
}

export interface TechnicianUpdate {
  specialization?: Specialization | string;
  availability_status?: AvailabilityStatus | string;
  latitude?: number;
  longitude?: number;
}
