import type { Assignment, AssignmentCreate, AssignmentUpdate } from "@smartcity/types";
import { apiClient } from "./client";

const BASE = "/v1/assignments";

export const assignmentsApi = {
  getAll: (params?: { skip?: number; limit?: number }) =>
    apiClient.get<Assignment[]>(BASE, { params }).then((r) => r.data),

  getByTechnician: (technicianId: string, params?: { status?: string }) =>
    apiClient
      .get<Assignment[]>(`${BASE}/technician/${technicianId}`, { params })
      .then((r) => r.data),

  getById: (id: string) =>
    apiClient.get<Assignment>(`${BASE}/${id}`).then((r) => r.data),

  create: (data: AssignmentCreate) =>
    apiClient.post<Assignment>(BASE, data).then((r) => r.data),

  update: (id: string, data: AssignmentUpdate) =>
    apiClient.patch<Assignment>(`${BASE}/${id}`, data).then((r) => r.data),
};
