import type { IncidentStatus } from "@smartcity/types";
import { Badge } from "./Badge";

const statusConfig: Record<IncidentStatus, { label: string; color: "gray" | "blue" | "green" | "yellow" | "red" | "orange" | "purple" }> = {
  CREATED:     { label: "En attente",   color: "gray"   },
  SCORED:      { label: "En attente",   color: "gray"   },
  DISPATCHED:  { label: "En attente",   color: "yellow" },
  ACCEPTED:    { label: "En cours",     color: "blue"   },
  RESOLVED:    { label: "Résolu",       color: "green"  },
  CANCELLED:   { label: "Annulé",       color: "red"    },
  reported:    { label: "En attente",   color: "gray"   },
  verified:    { label: "En attente",   color: "gray"   },
  assigned:    { label: "En attente",   color: "yellow" },
  in_progress: { label: "En cours",     color: "blue"   },
  resolved:    { label: "Résolu",       color: "green"  },
  rejected:    { label: "Annulé",       color: "red"    },
  closed:      { label: "Annulé",       color: "red"    },
};

interface StatusBadgeProps {
  status: IncidentStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const { label, color } = statusConfig[status] ?? { label: status, color: "gray" };
  return <Badge color={color}>{label}</Badge>;
}
