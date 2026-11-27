import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/server/auth/session";
import { listDocumentsForUser } from "@/server/documents/service";
import { timeAgo } from "@/lib/format";
import { DeleteDocumentButton } from "@/components/DeleteDocumentButton";
import { ImportButton } from "@/components/ImportButton";
import { NewDocumentButton } from "@/components/NewDocumentButton";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/RoleBadge";

export const metadata: Metadata = { title: "Documents" };

export default async function DashboardPage() {
  const user = await requireUser();
  const { owned, shared } = await listDocumentsForUser(user.id);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
          <p className="mt-1 text-sm text-slate-500">
            Create a document, or import a <strong>.txt</strong>, <strong>.md</strong> or{" "}
            <strong>.docx</strong> file (max 4 MB; images and tables aren&apos;t imported).
          </p>
        </div>
        <div className="flex items-start gap-2">
          <ImportButton />
          <NewDocumentButton />
        </div>
      </div>

      <section className="mt-8" aria-labelledby="owned-heading">
        <h2
          id="owned-heading"
          className="text-sm font-semibold uppercase tracking-wide text-slate-500"
        >
          My documents <span className="font-normal">({owned.length})</span>
        </h2>
        {owned.length === 0 ? (
          <EmptyState>
            You don&apos;t own any documents yet. Create one or import a file to get started.
          </EmptyState>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {owned.map((doc) => (
              <li
                key={doc.id}
                className="group flex items-center gap-3 px-4 py-3 hover:bg-slate-50"
              >
                <DocIcon />
                <Link href={`/docs/${doc.id}`} className="min-w-0 flex-1 focus:outline-none">
                  <span className="block truncate text-sm font-medium group-hover:text-blue-700">
                    {doc.title}
                  </span>
                  <span className="block text-xs text-slate-500">
                    Edited {timeAgo(doc.updatedAt)}
                  </span>
                </Link>
                {doc.shareCount > 0 && (
                  <span className="hidden text-xs text-slate-500 sm:inline">
                    Shared with {doc.shareCount} {doc.shareCount === 1 ? "person" : "people"}
                  </span>
                )}
                <DeleteDocumentButton id={doc.id} title={doc.title} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10" aria-labelledby="shared-heading">
        <h2
          id="shared-heading"
          className="text-sm font-semibold uppercase tracking-wide text-slate-500"
        >
          Shared with me <span className="font-normal">({shared.length})</span>
        </h2>
        {shared.length === 0 ? (
          <EmptyState>
            Nothing has been shared with you yet. Documents others share with you will appear here.
          </EmptyState>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {shared.map((doc) => (
              <li
                key={doc.id}
                className="group flex items-center gap-3 px-4 py-3 hover:bg-slate-50"
              >
                <DocIcon shared />
                <Link href={`/docs/${doc.id}`} className="min-w-0 flex-1 focus:outline-none">
                  <span className="block truncate text-sm font-medium group-hover:text-blue-700">
                    {doc.title}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Avatar name={doc.owner.name} email={doc.owner.email} size="sm" />
                    Owned by {doc.owner.name} · edited {timeAgo(doc.updatedAt)}
                  </span>
                </Link>
                <RoleBadge role={doc.role} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
      {children}
    </p>
  );
}

function DocIcon({ shared = false }: { shared?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${shared ? "bg-violet-50 text-violet-600" : "bg-blue-50 text-blue-600"}`}
    >
      <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor">
        <path d="M5 2a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.41A2 2 0 0 0 16.41 6L13 2.59A2 2 0 0 0 11.59 2H5Zm2 8h6a1 1 0 1 1 0 2H7a1 1 0 1 1 0-2Zm0 3h4a1 1 0 1 1 0 2H7a1 1 0 1 1 0-2Z" />
      </svg>
    </span>
  );
}
