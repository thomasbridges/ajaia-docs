import type { SaveStatus as Status } from "./saveQueue";

const LABELS: Record<Status, { text: string; className: string }> = {
  saved: { text: "All changes saved", className: "text-slate-500" },
  unsaved: { text: "Unsaved changes", className: "text-slate-500" },
  saving: { text: "Saving…", className: "text-slate-500" },
  offline: { text: "Offline: will retry on next edit", className: "text-amber-700" },
  conflict: { text: "Not saved: conflict", className: "text-red-700" },
  locked: { text: "Not saved", className: "text-red-700" },
  error: { text: "Couldn't save", className: "text-red-700" },
};

export function SaveStatus({ status }: { status: Status }) {
  const { text, className } = LABELS[status];
  return (
    <span
      role="status"
      aria-live="polite"
      data-testid="save-status"
      data-status={status}
      className={`whitespace-nowrap text-xs ${className}`}
    >
      {text}
    </span>
  );
}
