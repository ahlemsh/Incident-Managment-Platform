import type { User, UserCreate, UserUpdate } from "@smartcity/types";
import { apiClient } from "./client";

const BASE = "/v1/users";

export const usersApi = {
  getAll: () =>
    apiClient.get<User[]>(BASE).then((r) => r.data),

  getById: (id: string) =>
    apiClient.get<User>(`${BASE}/${id}`).then((r) => r.data),

  create: (data: UserCreate) =>
    apiClient.post<User>(BASE, data).then((r) => r.data),

  update: (id: string, data: UserUpdate) =>
    apiClient.patch<User>(`${BASE}/${id}`, data).then((r) => r.data),
};
