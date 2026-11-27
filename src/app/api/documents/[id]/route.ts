import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/server/auth/session";
import {
  deleteDocument,
  getDocument,
  renameDocument,
  updateDocumentContent,
} from "@/server/documents/service";
import { readJson, withErrorHandling } from "@/lib/http";
import { updateDocumentBodySchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/documents/[id]">;

export const GET = withErrorHandling(async (_req: NextRequest, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  return NextResponse.json({ document: await getDocument(user.id, id) });
});

/**
 * Body: `{ title }` to rename (last-write-wins), and/or
 * `{ content, baseVersion }` to save content (409 if baseVersion is stale).
 */
export const PATCH = withErrorHandling(async (request: NextRequest, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const body = updateDocumentBodySchema.parse(await readJson(request));

  const result: { title?: string; version?: number; updatedAt?: string } = {};
  if (body.title !== undefined) {
    Object.assign(result, await renameDocument(user.id, id, body.title));
  }
  if (body.content !== undefined) {
    Object.assign(
      result,
      await updateDocumentContent(user.id, id, {
        content: body.content,
        baseVersion: body.baseVersion!,
      }),
    );
  }
  return NextResponse.json({ document: result });
});

export const DELETE = withErrorHandling(async (_req: NextRequest, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await deleteDocument(user.id, id);
  return new NextResponse(null, { status: 204 });
});
