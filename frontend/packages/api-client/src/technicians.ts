import type { Technician, TechnicianCreate, TechnicianUpdate } from "@smartcity/types";
import { apiClient } from "./client";

const BASE = "/v1/technicians";

export const techniciansApi = {
  getAll: (params?: { skip?: number; limit?: number }) =>
    apiClient.get<Technician[]>(BASE, { params }).then((r) => r.data),

  getById: (id: string) =>
    apiClient.get<Technician>(`${BASE}/${id}`).then((r) => r.data),

  getMe: () =>
    apiClient.get<Technician>(`${BASE}/me`).then((r) => r.data),

  updateMyLocation: (data: TechnicianUpdate) =>
    apiClient.patch<Technician>(`${BASE}/me/location`, data).then((r) => r.data),

  create: (data: TechnicianCreate) =>
    apiClient.post<Technician>(BASE, data).then((r) => r.data),

  update: (id: string, data: TechnicianUpdate) =>
    apiClient.patch<Technician>(`${BASE}/${id}`, data).then((r) => r.data),
};
