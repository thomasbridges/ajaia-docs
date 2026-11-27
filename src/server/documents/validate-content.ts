import { getSchema, type JSONContent } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { createBaseExtensions } from "@/lib/editor/extensions";
import { PayloadTooLargeError, ValidationError } from "@/lib/errors";

/** ~1 MB of JSON is far more text than a real document in this app needs. */
export const MAX_CONTENT_BYTES = 1_000_000;

const schema = getSchema(createBaseExtensions());

/**
 * Validates document JSON against the *editor's* ProseMirror schema.
 *
 * A shape check (`type === "doc"`) isn't enough: a malformed node would be
 * saved fine but then crash the editor for every collaborator who opens the
 * document. `Node.fromJSON(...).check()` rejects unknown node/mark types and
 * invalid nesting, with no DOM required.
 */
export function assertValidContent(content: unknown): JSONContent {
  if (!content || typeof content !== "object" || (content as JSONContent).type !== "doc") {
    throw new ValidationError("Document content must be a Tiptap 'doc' node.", "invalid_content");
  }

  const size = new TextEncoder().encode(JSON.stringify(content)).byteLength;
  if (size > MAX_CONTENT_BYTES) {
    throw new PayloadTooLargeError("This document is too large to save (limit is about 1 MB).");
  }

  try {
    Node.fromJSON(schema, content).check();
  } catch {
    throw new ValidationError("Document content is malformed.", "invalid_content");
  }
  return content as JSONContent;
}
