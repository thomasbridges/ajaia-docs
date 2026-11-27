import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError, ValidationError } from "./errors";

export type ApiErrorBody = { error: { code: string; message: string } };

/**
 * Wraps a route handler so every failure becomes a consistent JSON error:
 * `{ error: { code, message } }`. Unknown errors are logged and returned as a
 * generic 500, so internals never leak to the client.
 */
export function withErrorHandling<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response>,
): (...args: Args) => Promise<Response> {
  return async (...args) => {
    try {
      return await handler(...args);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown): Response {
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    return json(400, "validation_error", issue?.message ?? "Invalid request.");
  }
  if (err instanceof AppError) {
    return json(err.status, err.code, err.message);
  }
  console.error("Unhandled API error:", err);
  return json(500, "internal_error", "Something went wrong. Please try again.");
}

function json(status: number, code: string, message: string) {
  return NextResponse.json<ApiErrorBody>({ error: { code, message } }, { status });
}

/** Parses a JSON body, turning malformed JSON into a 400 rather than a 500. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ValidationError("Request body must be valid JSON.");
  }
}
