import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/server/auth/session";
import { revokeShare } from "@/server/documents/service";
import { withErrorHandling } from "@/lib/http";

type Ctx = RouteContext<"/api/documents/[id]/shares/[userId]">;

export const DELETE = withErrorHandling(async (_req: NextRequest, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id, userId } = await ctx.params;
  await revokeShare(user.id, id, userId);
  return new NextResponse(null, { status: 204 });
});
