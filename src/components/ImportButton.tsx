"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api-client";
import { IMPORT_ACCEPT, IMPORT_MAX_BYTES, SUPPORTED_IMPORT_EXTENSIONS } from "@/lib/import-limits";

export function ImportButton() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;

    // Fast client-side checks; the server re-validates everything.
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (![...SUPPORTED_IMPORT_EXTENSIONS, ".markdown"].includes(ext)) {
      toast.error(`Unsupported file type. Supported: ${SUPPORTED_IMPORT_EXTENSIONS.join(", ")}.`);
      return;
    }
    if (file.size > IMPORT_MAX_BYTES) {
      toast.error("Files must be 4 MB or smaller.");
      return;
    }

    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    try {
      const { document } = await api<{ document: { id: string } }>("/api/documents/import", {
        method: "POST",
        body: form,
      });
      toast.success(`Imported “${file.name}”`);
      router.push(`/docs/${document.id}`);
    } catch (err) {
      toast.error((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
      >
        <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
          <path d="M10 3a1 1 0 0 1 1 1v6.59l2.3-2.3a1 1 0 1 1 1.4 1.42l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.42L9 10.6V4a1 1 0 0 1 1-1ZM4 15a1 1 0 0 1 1 1h10a1 1 0 1 1 0 2H5a2 2 0 0 1-2-2 1 1 0 0 1 1-1Z" />
        </svg>
        {busy ? "Importing…" : "Import file"}
      </button>
      <input
        ref={input}
        type="file"
        accept={IMPORT_ACCEPT}
        onChange={onChange}
        className="sr-only"
        aria-label="Import a .txt, .md or .docx file"
        data-testid="import-input"
      />
    </div>
  );
}
