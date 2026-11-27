import Link from "next/link";

export default function DocumentNotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <p className="text-sm font-semibold text-blue-600">404</p>
      <h1 className="mt-2 text-xl font-semibold">Document not found</h1>
      <p className="mt-2 text-sm text-slate-500">
        It may have been deleted, or it hasn&apos;t been shared with you. Ask the owner to share it
        with your account.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
      >
        Back to documents
      </Link>
    </main>
  );
}
