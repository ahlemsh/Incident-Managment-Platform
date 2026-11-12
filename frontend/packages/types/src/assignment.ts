import type { UUID } from "./common";

export type AssignmentStatus =
  | "pending"
  | "accepted"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "refused";

export interface Assignment {
  id: UUID;
  incident_id: UUID;
  technician_id: UUID;
  status: AssignmentStatus;
  assigned_at: string;
  accepted_at: string | null;
  completed_at: string | null;
}

export interface AssignmentCreate {
  incident_id: UUID;
  technician_id: UUID;
}

export interface AssignmentUpdate {
  status?: AssignmentStatus;
  completed_at?: string;
}
