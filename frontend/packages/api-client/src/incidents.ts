import axios from "axios";
import type { Incident, IncidentCreate, IncidentUpdate } from "@smartcity/types";
import { apiClient } from "./client";

const BASE = "/v1/incidents";

export const incidentsApi = {
  getAll: (params?: { skip?: number; limit?: number }) =>
    apiClient.get<Incident[]>(BASE, { params }).then((r) => r.data),

  getById: (id: string) =>
    apiClient.get<Incident>(`${BASE}/${id}`).then((r) => r.data),

  create: (data: IncidentCreate) =>
    apiClient.post<Incident>(`${BASE}/`, data).then((r) => r.data),

  update: (id: string, data: IncidentUpdate) =>
    apiClient.patch<Incident>(`${BASE}/${id}`, data).then((r) => r.data),

  delete: (id: string) =>
    apiClient.delete(`${BASE}/${id}`).then((r) => r.data),

  uploadPhoto: (incidentId: string, file: File): Promise<Incident> => {
    const form = new FormData();
    form.append("photo", file);
    // In dev (VITE_API_URL=http://localhost:8000) this bypasses the Vite proxy
    // to avoid multipart-boundary corruption. In K8s (VITE_API_URL=/api) it
    // uses a relative URL that goes through the ingress → api-gateway.
    const baseUrl = import.meta.env.VITE_API_URL || "/api";
    const url = `${baseUrl}/v1/incidents/${incidentId}/photo`;
    const token = localStorage.getItem("access_token");
    return axios.post<Incident>(url, form, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      timeout: 60_000,
    }).then((r) => r.data);
  },
};
