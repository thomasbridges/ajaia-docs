import { NextResponse } from "next/server";
import { destroySession } from "@/server/auth/session";

export async function POST(request: Request) {
  await destroySession();
  // 303 so a plain <form method="post"> sign-out button lands on /login via GET.
  return NextResponse.redirect(new URL("/login", request.url), 303);
}
