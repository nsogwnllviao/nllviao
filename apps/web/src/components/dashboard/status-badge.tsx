import type { JobStatus } from "@/lib/contracts";
import { messages } from "@/lib/messages";

function getStatusLabel(status: JobStatus): string {
  switch (status) {
    case "QUEUED":
      return messages.jobStatusQueued;
    case "RUNNING":
      return messages.jobStatusRunning;
    case "DONE":
      return messages.jobStatusDone;
    case "FAILED":
      return messages.jobStatusFailed;
    case "EXPIRED":
      return messages.jobStatusExpired;
    default:
      return messages.jobStatusUnknown;
  }
}

function getStatusClasses(status: JobStatus): string {
  switch (status) {
    case "QUEUED":
      return "bg-slate-100 text-slate-700";
    case "RUNNING":
      return "bg-blue-100 text-blue-800";
    case "DONE":
      return "bg-emerald-100 text-emerald-800";
    case "FAILED":
      return "bg-red-100 text-red-800";
    case "EXPIRED":
      return "bg-amber-100 text-amber-800";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

export function StatusBadge({ status }: { status: JobStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusClasses(status)}`}
    >
      {getStatusLabel(status)}
    </span>
  );
}
