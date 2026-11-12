import type { IncidentPriority } from "@smartcity/types";
import { Badge } from "./Badge";

const priorityConfig: Record<IncidentPriority, { label: string; color: "gray" | "blue" | "green" | "yellow" | "red" | "orange" | "purple" }> = {
  low:      { label: "Faible",    color: "gray"   },
  medium:   { label: "Moyenne",   color: "blue"   },
  high:     { label: "Haute",     color: "orange" },
  critical: { label: "Critique",  color: "red"    },
};

interface PriorityBadgeProps {
  priority: IncidentPriority;
}

export function PriorityBadge({ priority }: PriorityBadgeProps) {
  const { label, color } = priorityConfig[priority] ?? { label: priority, color: "gray" };
  return <Badge color={color}>{label}</Badge>;
}
