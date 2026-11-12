import type { Notification } from "@smartcity/types";
import { apiClient } from "./client";

const BASE = "/v1/notifications";

export const notificationsApi = {
  getAll: () =>
    apiClient.get<Notification[]>(BASE).then((r) => r.data),

  getByUser: (userId: string) =>
    apiClient.get<Notification[]>(`${BASE}/user/${userId}`).then((r) => r.data),

  getById: (id: string) =>
    apiClient.get<Notification>(`${BASE}/${id}`).then((r) => r.data),

  getUnread: (userId: string) =>
    apiClient
      .get<Notification[]>(`${BASE}/user/${userId}`, { params: { unread: true } })
      .then((r) => r.data),

  markAsRead: (id: string) =>
    apiClient.patch<Notification>(`${BASE}/${id}/read`).then((r) => r.data),

  markAllRead: (userId: string) =>
    apiClient
      .patch<{ updated: number }>(`${BASE}/user/${userId}/read-all`)
      .then((r) => r.data),

  delete: (id: string) =>
    apiClient.delete(`${BASE}/${id}`).then((r) => r.data),
};
