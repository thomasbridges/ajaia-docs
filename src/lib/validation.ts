import { z } from "zod";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const DEFAULT_TITLE = "Untitled document";

export const titleSchema = z
  .string()
  .trim()
  .min(1, "Title can't be empty.")
  .max(200, "Title must be 200 characters or fewer.");

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required.")
  .pipe(z.email("Enter a valid email address."))
  .transform(normalizeEmail);

export const roleSchema = z.enum(["viewer", "editor"]);

export const loginBodySchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required.").max(200),
});

export const createDocumentBodySchema = z.object({
  title: titleSchema.optional(),
});

/**
 * PATCH /api/documents/[id]. A rename is last-write-wins and doesn't touch
 * `version`; a content save must say which version it was based on.
 */
export const updateDocumentBodySchema = z
  .object({
    title: titleSchema.optional(),
    content: z.unknown().optional(),
    baseVersion: z.number().int().positive().optional(),
  })
  .refine((b) => b.title !== undefined || b.content !== undefined, {
    message: "Nothing to update.",
  })
  .refine((b) => b.content === undefined || b.baseVersion !== undefined, {
    message: "baseVersion is required when saving content.",
    path: ["baseVersion"],
  });

export const shareBodySchema = z.object({
  email: emailSchema,
  role: roleSchema,
});

export const uuidSchema = z.uuid();
