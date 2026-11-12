import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { assignmentsApi } from "@smartcity/api-client";
import { useAuth } from "@smartcity/auth-ui";
import { Card, CardBody, Badge, Spinner } from "@smartcity/ui";
import type { AssignmentStatus } from "@smartcity/types";

const statusColor: Record<AssignmentStatus, "gray" | "yellow" | "blue" | "green" | "red"> = {
  pending:     "yellow",
  accepted:    "blue",
  in_progress: "blue",
  completed:   "green",
  cancelled:   "red",
  refused:     "red",
};

const statusLabel: Record<AssignmentStatus, string> = {
  pending:     "En attente",
  accepted:    "Acceptée",
  in_progress: "En cours",
  completed:   "Terminée",
  cancelled:   "Annulée",
  refused:     "Refusée",
};

export default function AssignmentsPage() {
  const { user } = useAuth();
  const { data: assignments, isLoading } = useQuery({
    queryKey: ["assignments", "technician", user?.id],
    queryFn: () => assignmentsApi.getByTechnician(user!.id),
    enabled: !!user?.id,
  });

  if (isLoading) return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900">Mes missions</h1>
      {assignments?.length === 0 && <p className="text-gray-500">Aucune mission assignée.</p>}
      {assignments?.map((a) => (
        <Link key={a.id} to={`/assignments/${a.id}`}>
          <Card className="hover:shadow-md transition-shadow">
            <CardBody>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-gray-400 font-mono">
                    Incident: {a.incident_id.slice(0, 8)}…
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    Assignée le {new Date(a.assigned_at).toLocaleDateString("fr-FR")}
                  </p>
                </div>
                <Badge color={statusColor[a.status]}>{statusLabel[a.status]}</Badge>
              </div>
            </CardBody>
          </Card>
        </Link>
      ))}
    </div>
  );
}
