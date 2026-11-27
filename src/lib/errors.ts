/**
 * Typed application errors. Service code throws these; `src/lib/http.ts`
 * maps them to HTTP responses with a consistent `{ error: { code, message } }`
 * body, so the client can branch on `code` instead of parsing messages.
 */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, code = "validation_error") {
    super(400, code, message);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Please sign in to continue.") {
    super(401, "unauthorized", message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You don't have permission to do that.") {
    super(403, "forbidden", message);
  }
}

/** Also used when a user has no access at all, so we don't leak existence. */
export class NotFoundError extends AppError {
  constructor(message = "Document not found.") {
    super(404, "not_found", message);
  }
}

export class ConflictError extends AppError {
  constructor(message = "This document was changed by someone else.") {
    super(409, "conflict", message);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message: string) {
    super(413, "payload_too_large", message);
  }
}

export class UnprocessableError extends AppError {
  constructor(message: string, code = "unprocessable") {
    super(422, code, message);
  }
}
