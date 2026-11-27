import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/server/auth/session";
import { listShares, shareDocument } from "@/server/documents/service";
import { readJson, withErrorHandling } from "@/lib/http";
import { shareBodySchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/documents/[id]/shares">;

export const GET = withErrorHandling(async (_req: NextRequest, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  return NextResponse.json({ shares: await listShares(user.id, id) });
});

/** Grant access by email, or change the role of someone who already has access. */
export const POST = withErrorHandling(async (request: NextRequest, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const body = shareBodySchema.parse(await readJson(request));
  return NextResponse.json({ share: await shareDocument(user.id, id, body) });
});
