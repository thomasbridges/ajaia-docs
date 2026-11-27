"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api-client";

export function DeleteDocumentButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onDelete() {
    if (
      !window.confirm(
        `Delete “${title}”? This can't be undone, and anyone it's shared with will lose access.`,
      )
    )
      return;
    setBusy(true);
    try {
      await api(`/api/documents/${id}`, { method: "DELETE" });
      toast.success("Document deleted");
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={onDelete}
      disabled={busy}
      aria-label={`Delete ${title}`}
      className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 opacity-100 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
    >
      {busy ? "Deleting…" : "Delete"}
    </button>
  );
}
