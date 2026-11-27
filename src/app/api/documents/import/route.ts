import { NextResponse } from "next/server";
import { requireApiUser } from "@/server/auth/session";
import { importDocument } from "@/server/documents/service";
import { PayloadTooLargeError, ValidationError } from "@/lib/errors";
import { withErrorHandling } from "@/lib/http";
import { IMPORT_MAX_BYTES } from "@/lib/import-limits";

/** Upload a .txt / .md / .docx file (multipart field "file") → new editable document. */
export const POST = withErrorHandling(async (request: Request) => {
  const user = await requireApiUser();

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > IMPORT_MAX_BYTES + 64 * 1024) {
    throw new PayloadTooLargeError("Files must be 4 MB or smaller.");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ValidationError("Expected a multipart form upload with a 'file' field.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    throw new ValidationError("Choose a file to import.", "missing_file");
  }

  const doc = await importDocument(user.id, {
    name: file.name,
    bytes: new Uint8Array(await file.arrayBuffer()),
  });
  return NextResponse.json({ document: doc }, { status: 201 });
});
