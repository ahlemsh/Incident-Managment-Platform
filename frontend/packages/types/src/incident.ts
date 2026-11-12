import type { UUID } from "./common";

export type IncidentStatus =
  | "CREATED"
  | "SCORED"
  | "DISPATCHED"
  | "ACCEPTED"
  | "RESOLVED"
  | "CANCELLED"
  | "reported"
  | "verified"
  | "assigned"
  | "in_progress"
  | "resolved"
  | "rejected"
  | "closed";

export type IncidentPriority = "low" | "medium" | "high" | "critical";

export interface Incident {
  id: UUID;
  citizen_id: UUID;
  title: string;
  description: string;
  category: string;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  status: IncidentStatus;
  priority: IncidentPriority;
  created_at: string;
  updated_at: string;
  photo_url?: string | null;
}

export interface IncidentCreate {
  citizen_id?: UUID;
  title: string;
  description: string;
  category: string;
  latitude: number;
  longitude: number;
  address?: string;
}

export interface IncidentUpdate {
  title?: string;
  description?: string;
  category?: string;
  status?: IncidentStatus;
  priority?: IncidentPriority;
  latitude?: number;
  longitude?: number;
  address?: string;
  // photo_url is intentionally not writable here; use the dedicated POST /{id}/photo endpoint
  photo_url?: string | null;
}
