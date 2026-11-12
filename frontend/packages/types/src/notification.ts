import type { UUID } from "./common";

export type NotificationChannel = "in_app" | "email" | "sms" | "push";
export type NotificationStatus = "pending" | "sent" | "failed" | "read";

export interface Notification {
  id: UUID;
  user_id: UUID;
  incident_id: UUID | null;
  type: string;
  title: string;
  message: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  created_at: string;
  sent_at: string | null;
}
