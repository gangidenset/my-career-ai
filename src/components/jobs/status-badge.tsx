import {
  getStatusMeta,
  type ApplicationStatus,
  type StatusStage,
} from "@/lib/constants/application-status";
import { cn } from "@/lib/utils";

const STAGE_STYLE: Record<StatusStage, string> = {
  before: "bg-muted text-muted-foreground",
  in_progress: "bg-accent text-accent-foreground",
  offered: "bg-navy text-navy-foreground",
  closed: "bg-muted text-muted-foreground line-through decoration-1",
};

export function StatusBadge({
  status,
  className,
}: {
  status: ApplicationStatus;
  className?: string;
}) {
  const meta = getStatusMeta(status);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        STAGE_STYLE[meta.stage],
        className,
      )}
    >
      {meta.label}
    </span>
  );
}
