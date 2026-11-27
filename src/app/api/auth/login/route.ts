import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { createSession } from "@/server/auth/session";
import { UnauthorizedError } from "@/lib/errors";
import { readJson, withErrorHandling } from "@/lib/http";
import { loginBodySchema } from "@/lib/validation";

export const POST = withErrorHandling(async (request: Request) => {
  const { email, password } = loginBodySchema.parse(await readJson(request));

  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  // Same message for unknown email and wrong password: don't reveal which accounts exist.
  const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !ok) throw new UnauthorizedError("Incorrect email or password.");

  await createSession(user.id);
  return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email } });
});
