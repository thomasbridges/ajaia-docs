import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireUser } from "@/server/auth/session";
import { getDocument } from "@/server/documents/service";
import { NotFoundError } from "@/lib/errors";
import { DocumentEditor } from "@/components/editor/DocumentEditor";

/** Cached per request so generateMetadata and the page share one query. */
const loadDocument = cache(async (id: string) => {
  const user = await requireUser();
  try {
    return await getDocument(user.id, id);
  } catch (err) {
    // No access and doesn't exist look the same, on purpose.
    if (err instanceof NotFoundError) notFound();
    throw err;
  }
});

export async function generateMetadata({ params }: PageProps<"/docs/[id]">): Promise<Metadata> {
  const { id } = await params;
  const doc = await loadDocument(id);
  return { title: doc.title };
}

export default async function DocumentPage({ params }: PageProps<"/docs/[id]">) {
  const { id } = await params;
  const doc = await loadDocument(id);
  // key: remount the editor if we navigate between documents.
  return <DocumentEditor key={doc.id} initial={doc} />;
}
