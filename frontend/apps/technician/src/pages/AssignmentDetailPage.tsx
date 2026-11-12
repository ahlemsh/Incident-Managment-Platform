import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { assignmentsApi, incidentsApi, usersApi } from "@smartcity/api-client";
import { Card, CardBody, Button, Spinner } from "@smartcity/ui";

export default function AssignmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: assignment, isLoading } = useQuery({
    queryKey: ["assignments", id],
    queryFn: () => assignmentsApi.getById(id!),
    enabled: !!id,
  });

  const { data: incident } = useQuery({
    queryKey: ["incidents", assignment?.incident_id],
    queryFn: () => incidentsApi.getById(assignment!.incident_id),
    enabled: !!assignment?.incident_id,
  });

  const { data: citizen } = useQuery({
    queryKey: ["users", incident?.citizen_id],
    queryFn: () => usersApi.getById(incident!.citizen_id),
    enabled: !!incident?.citizen_id,
  });

  const updateMutation = useMutation({
    mutationFn: (status: string) =>
      assignmentsApi.update(id!, { status: status as any }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      toast.success("Statut mis à jour.");
    },
    onError: () => toast.error("Erreur lors de la mise à jour."),
  });

  if (isLoading) return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;
  if (!assignment) return <p className="text-gray-500">Mission introuvable.</p>;

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>← Retour</Button>
      <h1 className="text-xl font-bold text-gray-900">Détail de la mission</h1>

      {/* Infos de l'incident */}
      <Card>
        <CardBody className="space-y-3">
          <p className="text-xs text-slate-400 uppercase tracking-wide font-medium">Incident</p>

          {incident ? (
            <>
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Titre</p>
                <p className="text-sm font-semibold text-gray-800">{incident.title}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Catégorie</p>
                <p className="text-sm text-gray-700">{incident.category}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Description</p>
                <p className="text-sm text-gray-700 whitespace-pre-line">{incident.description}</p>
              </div>
              {incident.address && (
                <div>
                  <p className="text-xs text-gray-400 uppercase tracking-wide">Adresse</p>
                  <p className="text-sm text-gray-700">📍 {incident.address}</p>
                </div>
              )}
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Signalé le</p>
                <p className="text-sm text-gray-700">
                  {new Date(incident.created_at).toLocaleString("fr-FR", {
                    day: "2-digit", month: "2-digit", year: "numeric",
                    hour: "2-digit", minute: "2-digit",
                  })}
                </p>
              </div>
              {incident.photo_url && (
                <div>
                  <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Photo</p>
                  <img
                    src={incident.photo_url}
                    alt="Photo de l'incident"
                    className="rounded-xl max-h-48 object-cover w-full"
                  />
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-gray-400 font-mono">{assignment.incident_id}</p>
          )}
        </CardBody>
      </Card>

      {/* Infos du citoyen */}
      {citizen && (
        <Card>
          <CardBody className="space-y-3">
            <p className="text-xs text-slate-400 uppercase tracking-wide font-medium">Signalé par</p>
            <div>
              <p className="text-sm font-semibold text-gray-800">
                {citizen.first_name} {citizen.last_name}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide">Email</p>
              <a href={`mailto:${citizen.email}`} className="text-sm text-blue-600 hover:underline">
                {citizen.email}
              </a>
            </div>
            {citizen.phone && (
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">Téléphone</p>
                <a href={`tel:${citizen.phone}`} className="text-sm text-blue-600 hover:underline">
                  {citizen.phone}
                </a>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Statut de l'assignment */}
      <Card>
        <CardBody className="space-y-3">
          <p className="text-xs text-slate-400 uppercase tracking-wide font-medium">Mission</p>
          <div>
            <p className="text-xs text-gray-400 uppercase tracking-wide">Statut</p>
            <p className="text-sm text-gray-700 capitalize">{assignment.status}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400 uppercase tracking-wide">Assignée le</p>
            <p className="text-sm text-gray-700">
              {new Date(assignment.assigned_at).toLocaleDateString("fr-FR")}
            </p>
          </div>
        </CardBody>
      </Card>

      {/* Actions */}
      {assignment.status === "pending" && (
        <div className="flex gap-3">
          <Button
            className="flex-1"
            onClick={() => updateMutation.mutate("accepted")}
            loading={updateMutation.isPending}
          >
            ✅ Accepter la mission
          </Button>
          <Button
            className="flex-1"
            variant="secondary"
            onClick={() => {
              if (window.confirm("Refuser cette mission ? Elle sera réaffectée à un autre technicien.")) {
                updateMutation.mutate("refused");
              }
            }}
            loading={updateMutation.isPending}
          >
            ❌ Refuser
          </Button>
        </div>
      )}
      {assignment.status === "accepted" && (
        <Button className="w-full" onClick={() => updateMutation.mutate("in_progress")}
          loading={updateMutation.isPending}>
          🔧 Démarrer
        </Button>
      )}
      {assignment.status === "in_progress" && (
        <Button className="w-full" variant="secondary"
          onClick={() => updateMutation.mutate("completed")}
          loading={updateMutation.isPending}>
          ✔️ Marquer comme terminée
        </Button>
      )}
    </div>
  );
}
