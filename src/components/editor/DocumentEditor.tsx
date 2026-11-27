"use client";

import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api-client";
import { createBaseExtensions } from "@/lib/editor/extensions";
import type { DocumentView } from "@/server/documents/service";
import { ShareDialog } from "../ShareDialog";
import { RoleBadge } from "../ui/RoleBadge";
import { SaveStatus } from "./SaveStatus";
import { TitleInput } from "./TitleInput";
import { Toolbar } from "./Toolbar";
import { useAutosave, type BlockedReason } from "./useAutosave";

const BLOCKED_COPY: Record<Exclude<BlockedReason, "conflict">, string> = {
  forbidden:
    "Your access to this document changed. You can no longer edit it, and your latest changes weren't saved.",
  not_found:
    "This document was deleted or is no longer shared with you. Your latest changes weren't saved.",
  unauthorized:
    "You were signed out. Sign in again to keep editing. Your latest changes weren't saved.",
};

export function DocumentEditor({ initial }: { initial: DocumentView }) {
  const [doc, setDoc] = useState(initial);
  const [blocked, setBlocked] = useState<BlockedReason | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [resolving, setResolving] = useState(false);

  const canEdit =
    (doc.role === "owner" || doc.role === "editor") &&
    blocked !== "forbidden" &&
    blocked !== "not_found" &&
    blocked !== "unauthorized";

  const { status, queueRef } = useAutosave({
    documentId: doc.id,
    initialVersion: initial.version,
    enabled: canEdit,
    onBlocked: setBlocked,
  });

  const extensions = useMemo(
    () => [...createBaseExtensions(), Placeholder.configure({ placeholder: "Start writing…" })],
    [],
  );

  const editor = useEditor({
    extensions,
    content: initial.content,
    editable: canEdit,
    immediatelyRender: false, // required with SSR (Next.js)
    editorProps: {
      attributes: {
        class:
          "prose prose-slate max-w-none focus:outline-none prose-headings:font-semibold prose-p:my-2 prose-code:rounded prose-code:bg-slate-100 prose-code:px-1 prose-code:py-0.5 prose-code:font-normal prose-code:before:content-none prose-code:after:content-none",
        "aria-label": "Document body",
        "data-testid": "editor",
      },
    },
    // Only real document edits are saved. (Tiptap also emits "update" for
    // non-content events such as setEditable(); saving those would bump the
    // version and hand other collaborators a spurious conflict.)
    onUpdate: ({ editor, transaction }) => {
      if (transaction.docChanged) queueRef.current?.schedule(editor.getJSON());
    },
  });

  useEffect(() => {
    editor?.setEditable(canEdit, false); // false: don't emit an "update" event
  }, [editor, canEdit]);

  useEffect(() => {
    document.title = `${doc.title} · Ajaia Docs`;
  }, [doc.title]);

  // Back/forward navigation can restore a cached server render with stale
  // content and version. Re-fetch once on mount so our baseVersion is current.
  useEffect(() => {
    if (!editor) return;
    let cancelled = false;
    api<{ document: DocumentView }>(`/api/documents/${initial.id}`)
      .then(({ document: fresh }) => {
        if (cancelled) return;
        setDoc((d) => ({ ...d, title: fresh.title, role: fresh.role }));
        const q = queueRef.current;
        if (fresh.version !== (q?.getVersion() ?? initial.version) && !q?.hasUnsavedChanges()) {
          editor.commands.setContent(fresh.content, { emitUpdate: false });
          q?.setVersion(fresh.version);
        }
      })
      .catch(() => {
        /* the server render already gave us usable content */
      });
    return () => {
      cancelled = true;
    };
  }, [editor, initial.id, initial.version, queueRef]);

  async function fetchLatest() {
    const { document: latest } = await api<{ document: DocumentView }>(`/api/documents/${doc.id}`);
    return latest;
  }

  async function reloadLatest() {
    if (!editor) return;
    setResolving(true);
    try {
      const latest = await fetchLatest();
      editor.commands.setContent(latest.content, { emitUpdate: false });
      queueRef.current?.reset(latest.version);
      setDoc((d) => ({ ...d, title: latest.title }));
      setBlocked(null);
      toast.success("Loaded the latest version");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setResolving(false);
    }
  }

  async function overwriteWithMine() {
    if (!editor) return;
    setResolving(true);
    try {
      const latest = await fetchLatest();
      setBlocked(null);
      await queueRef.current?.resolveConflict(latest.version, editor.getJSON());
      toast.success("Your version was saved");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setResolving(false);
    }
  }

  const closeShare = useCallback(() => setShareOpen(false), []);
  const isOwner = doc.role === "owner";

  return (
    <main className="flex flex-1 flex-col">
      <div className="sticky top-14 z-10 border-b border-slate-200 bg-slate-50/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2">
          <Link
            href="/"
            className="shrink-0 rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-200/60"
            aria-label="Back to documents"
          >
            ← <span className="hidden sm:inline">Documents</span>
          </Link>
          <div className="min-w-0 flex-1">
            <TitleInput
              key={doc.title}
              documentId={doc.id}
              title={doc.title}
              editable={canEdit}
              onRenamed={(title) => setDoc((d) => ({ ...d, title }))}
            />
          </div>
          {canEdit && <SaveStatus status={status} />}
          {!isOwner && <RoleBadge role={doc.role} />}
          {isOwner && (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="shrink-0 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              Share
            </button>
          )}
        </div>
        {canEdit && editor && (
          <div className="mx-auto max-w-5xl px-4 pb-2">
            <Toolbar editor={editor} />
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-5xl px-4 py-6">
        {doc.role === "viewer" && !blocked && (
          <Banner tone="amber">
            <strong>View only.</strong> {doc.owner.name} ({doc.owner.email}) owns this document and
            has given you read access.
          </Banner>
        )}
        {blocked === "conflict" && (
          <Banner tone="red">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>
                <strong>Someone else saved changes</strong> while you were editing. Your recent
                edits are still here but aren&apos;t saved yet.
              </span>
              <span className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={resolving}
                  onClick={() => void reloadLatest()}
                  className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-50 disabled:opacity-50"
                >
                  Load latest (discard mine)
                </button>
                <button
                  type="button"
                  disabled={resolving}
                  onClick={() => void overwriteWithMine()}
                  className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-50"
                >
                  Keep mine (overwrite)
                </button>
              </span>
            </div>
          </Banner>
        )}
        {blocked && blocked !== "conflict" && (
          <Banner tone="red">
            {BLOCKED_COPY[blocked]}{" "}
            {blocked === "unauthorized" ? (
              <a href={`/login?next=/docs/${doc.id}`} className="font-medium underline">
                Sign in
              </a>
            ) : (
              <Link href="/" className="font-medium underline">
                Back to documents
              </Link>
            )}
          </Banner>
        )}

        <article className="doc-editor mx-auto min-h-[70vh] max-w-3xl rounded-lg border border-slate-200 bg-white px-6 py-8 shadow-sm sm:px-14 sm:py-12">
          {editor ? <EditorContent editor={editor} /> : <EditorSkeleton />}
        </article>
      </div>

      {shareOpen && isOwner && (
        <ShareDialog documentId={doc.id} title={doc.title} owner={doc.owner} onClose={closeShare} />
      )}
    </main>
  );
}

function Banner({ tone, children }: { tone: "amber" | "red"; children: React.ReactNode }) {
  const styles =
    tone === "amber"
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : "border-red-200 bg-red-50 text-red-900";
  return (
    <div
      role={tone === "red" ? "alert" : "note"}
      className={`mx-auto mb-4 max-w-3xl rounded-lg border px-4 py-3 text-sm ${styles}`}
    >
      {children}
    </div>
  );
}

function EditorSkeleton() {
  return (
    <div aria-hidden className="animate-pulse space-y-3">
      <div className="h-7 w-1/2 rounded bg-slate-100" />
      <div className="h-4 w-full rounded bg-slate-100" />
      <div className="h-4 w-5/6 rounded bg-slate-100" />
    </div>
  );
}
