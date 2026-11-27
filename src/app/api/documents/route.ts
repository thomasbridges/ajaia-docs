import { NextResponse } from "next/server";
import { requireApiUser } from "@/server/auth/session";
import { createDocument } from "@/server/documents/service";
import { withErrorHandling } from "@/lib/http";
import { createDocumentBodySchema } from "@/lib/validation";

/** Create a new, empty document owned by the current user. */
export const POST = withErrorHandling(async (request: Request) => {
  const user = await requireApiUser();
  // The body is optional: `POST /api/documents` with no body creates "Untitled document".
  const body = createDocumentBodySchema.parse(await request.json().catch(() => ({})));
  const doc = await createDocument(user.id, body);
  return NextResponse.json({ document: doc }, { status: 201 });
});
