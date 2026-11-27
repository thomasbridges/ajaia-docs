"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api-client";

/**
 * Inline document title. Saves on blur or Enter; Escape reverts.
 * The parent keys this component by title, so external title changes reset it.
 */
export function TitleInput({
  documentId,
  title,
  editable,
  onRenamed,
}: {
  documentId: string;
  title: string;
  editable: boolean;
  onRenamed: (title: string) => void;
}) {
  const [value, setValue] = useState(title);
  const saved = useRef(title);
  const [saving, setSaving] = useState(false);

  async function commit() {
    const next = value.trim();
    if (!next) {
      setValue(saved.current);
      return;
    }
    if (next === saved.current) return;
    setSaving(true);
    try {
      const { document } = await api<{ document: { title: string } }>(
        `/api/documents/${documentId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ title: next }),
        },
      );
      saved.current = document.title;
      setValue(document.title);
      onRenamed(document.title);
    } catch (err) {
      toast.error((err as Error).message);
      setValue(saved.current);
    } finally {
      setSaving(false);
    }
  }

  if (!editable) {
    return <h1 className="truncate px-2 text-lg font-semibold">{title}</h1>;
  }

  return (
    <input
      aria-label="Document title"
      value={value}
      maxLength={200}
      disabled={saving}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setValue(saved.current);
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
      className="w-full min-w-0 truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-lg font-semibold hover:border-slate-200 focus:border-blue-400 focus:bg-white focus:outline-none"
    />
  );
}
