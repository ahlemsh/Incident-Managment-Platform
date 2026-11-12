import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { notificationsApi } from "@smartcity/api-client";
import { useAuth } from "@smartcity/auth-ui";
import { Card, CardBody, Spinner } from "@smartcity/ui";
import type { Notification } from "@smartcity/types";

type Tab = "all" | "unread";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function sortByRecent(list: Notification[] | undefined): Notification[] {
  if (!list) return [];
  return [...list].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

function NotificationCard({
  n,
  onClick,
  onMarkAsRead,
  onDelete,
}: {
  n: Notification;
  onClick?: () => void;
  onMarkAsRead?: () => void;
  onDelete: () => void;
}) {
  const isUnread = n.status !== "read";
  const body = (
    <CardBody>
      <p className={`${isUnread ? "font-bold text-gray-900" : "font-semibold text-gray-700"}`}>
        {n.title}
      </p>
      <p className={`mt-1 text-sm ${isUnread ? "text-gray-700" : "text-gray-500"}`}>
        {n.message}
      </p>
      {n.incident_id && (
        <p className="mt-1 text-xs text-slate-400">
          Signalement #{n.incident_id.slice(0, 8).toUpperCase()}
        </p>
      )}
      <p className="mt-2 text-xs text-gray-400">{formatDate(n.created_at)}</p>
      <div className="mt-3 flex gap-2">
        {isUnread && onMarkAsRead && (
          <button
            type="button"
            onClick={(event) => { event.stopPropagation(); onMarkAsRead(); }}
            className="rounded-lg border border-blue-200 px-3 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
          >
            Marquer comme lue
          </button>
        )}
        <button
          type="button"
          onClick={(event) => { event.stopPropagation(); onDelete(); }}
          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
        >
          Supprimer
        </button>
      </div>
    </CardBody>
  );

  return n.incident_id && onClick ? (
    <div onClick={onClick} className="cursor-pointer">
      <Card className={`hover:shadow-md transition-shadow ${isUnread ? "border-l-4 border-l-blue-500" : ""}`}>{body}</Card>
    </div>
  ) : (
    <Card className={isUnread ? "border-l-4 border-l-blue-500" : ""}>{body}</Card>
  );
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("all");

  const { data: allNotifs, isLoading: loadingAll } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: () => notificationsApi.getByUser(user!.id),
    enabled: !!user?.id,
  });

  const { data: unreadNotifs, isLoading: loadingUnread } = useQuery({
    queryKey: ["notifications-unread", user?.id],
    queryFn: () => notificationsApi.getUnread(user!.id),
    enabled: !!user?.id,
  });

  const markAsReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications-unread"] });
      queryClient.invalidateQueries({ queryKey: ["notifications", user!.id] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(user!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications-unread", user!.id] });
      queryClient.invalidateQueries({ queryKey: ["notifications", user!.id] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications-unread", user!.id] });
      queryClient.invalidateQueries({ queryKey: ["notifications", user!.id] });
    },
  });

  const isLoading = tab === "all" ? loadingAll : loadingUnread;
  const sorted = sortByRecent(tab === "all" ? allNotifs : unreadNotifs);
  const unreadCount = unreadNotifs?.length ?? 0;

  function handleClick(n: Notification) {
    if (!n.incident_id) return;
    markAsReadMutation.mutate(n.id);
    navigate(`/incidents/${n.incident_id}`);
  }

  if (isLoading) {
    return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900">Notifications</h1>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => markAllReadMutation.mutate()}
          disabled={unreadCount === 0 || markAllReadMutation.isPending}
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {markAllReadMutation.isPending ? "Mise à jour..." : "Tout marquer comme lu"}
        </button>
      </div>

      {/* Onglets */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab("all")}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            tab === "all"
              ? "bg-blue-600 text-white"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          Toutes
          {allNotifs && allNotifs.length > 0 && (
            <span className={`ml-2 text-xs ${tab === "all" ? "text-blue-100" : "text-slate-400"}`}>
              {allNotifs.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setTab("unread")}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            tab === "unread"
              ? "bg-blue-600 text-white"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          Non lues
          {unreadCount > 0 && (
            <span className={`ml-2 text-xs ${tab === "unread" ? "text-blue-100" : "text-red-500"}`}>
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* Liste */}
      {sorted.length === 0 ? (
        <p className="text-gray-500">
          {tab === "unread" ? "Aucune notification non lue." : "Aucune notification."}
        </p>
      ) : (
        sorted.map((n) => (
          <NotificationCard
            key={n.id}
            n={n}
            onClick={n.incident_id ? () => handleClick(n) : undefined}
            onMarkAsRead={n.status !== "read" ? () => markAsReadMutation.mutate(n.id) : undefined}
            onDelete={() => {
              if (window.confirm("Supprimer cette notification ?")) {
                deleteMutation.mutate(n.id);
              }
            }}
          />
        ))
      )}
    </div>
  );
}
