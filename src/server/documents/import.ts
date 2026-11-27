import type { JSONContent } from "@tiptap/core";
import { generateJSON } from "@tiptap/html/server";
import mammoth from "mammoth";
import { marked } from "marked";
import { createBaseExtensions } from "@/lib/editor/extensions";
import { IMPORT_MAX_BYTES, SUPPORTED_IMPORT_EXTENSIONS } from "@/lib/import-limits";
import { PayloadTooLargeError, UnprocessableError, ValidationError } from "@/lib/errors";
import { assertValidContent } from "./validate-content";

type ImportKind = "txt" | "md" | "docx";

const KIND_BY_EXTENSION: Record<string, ImportKind> = {
  ".txt": "txt",
  ".md": "md",
  ".markdown": "md",
  ".docx": "docx",
};

export interface ImportedDocument {
  title: string;
  content: JSONContent;
}

/**
 * Turns an uploaded file into a new editable document.
 *
 * Pipeline: file → HTML (marked / mammoth / escaped paragraphs) → Tiptap JSON
 * via the editor's own schema. That last step is also our sanitizer: the
 * ProseMirror parser only keeps nodes and marks the schema defines, so
 * `<script>`, `<iframe>`, inline styles, event handlers, images and tables
 * are dropped rather than smuggled into the document.
 *
 * We trust file *contents* rather than the browser-supplied MIME type (which
 * is unreliable for .md); .docx must be a real ZIP container and text files
 * must be valid UTF-8.
 */
export async function convertFileToDocument(file: {
  name: string;
  bytes: Uint8Array;
}): Promise<ImportedDocument> {
  const extension = extensionOf(file.name);
  const kind = KIND_BY_EXTENSION[extension];
  if (!kind) {
    throw new ValidationError(
      `Unsupported file type. Supported: ${SUPPORTED_IMPORT_EXTENSIONS.join(", ")}.`,
      "unsupported_file_type",
    );
  }
  if (file.bytes.byteLength === 0) {
    throw new ValidationError("That file is empty.", "empty_file");
  }
  if (file.bytes.byteLength > IMPORT_MAX_BYTES) {
    throw new PayloadTooLargeError("Files must be 4 MB or smaller.");
  }

  const html = await toHtml(kind, file.bytes);
  const content = generateJSON(html, createBaseExtensions()) as JSONContent;

  if (!hasText(content)) {
    throw new UnprocessableError("We couldn't find any text in that file.", "no_text");
  }

  try {
    return { title: titleFromFilename(file.name), content: assertValidContent(content) };
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      throw new PayloadTooLargeError(
        "That file has more text than a single document supports (about 1 MB of text). Try splitting it.",
      );
    }
    throw err;
  }
}

async function toHtml(kind: ImportKind, bytes: Uint8Array): Promise<string> {
  switch (kind) {
    case "txt":
      return plainTextToHtml(decodeUtf8(bytes));
    case "md":
      return marked.parse(decodeUtf8(bytes), { async: false, gfm: true });
    case "docx":
      return docxToHtml(bytes);
  }
}

async function docxToHtml(bytes: Uint8Array): Promise<string> {
  // .docx files are ZIP containers: "PK\x03\x04".
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (!isZip) {
    throw new UnprocessableError(
      "That doesn't look like a valid .docx file. Older .doc files aren't supported. Save it as .docx and try again.",
      "invalid_docx",
    );
  }
  try {
    const result = await mammoth.convertToHtml(
      { buffer: Buffer.from(bytes) },
      {
        // Mammoth ignores underline by default; keep it, since our editor supports it.
        styleMap: ["u => u"],
        // Images aren't supported by our schema; don't inline megabytes of base64.
        convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
      },
    );
    return result.value;
  } catch {
    throw new UnprocessableError(
      "We couldn't read that .docx file. It may be corrupted.",
      "invalid_docx",
    );
  }
}

function decodeUtf8(bytes: Uint8Array): string {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (text.includes("\u0000")) throw new Error("binary");
    return text.replace(/^﻿/, ""); // strip BOM
  } catch {
    throw new UnprocessableError(
      "That file isn't readable text. Text and Markdown files must be UTF-8.",
      "invalid_text",
    );
  }
}

/** Blank lines separate paragraphs; single newlines become line breaks. */
export function plainTextToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${block.split("\n").map(escapeHtml).join("<br>")}</p>`)
    .join("");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function extensionOf(filename: string): string {
  const match = /\.[^./\\]+$/.exec(filename.trim().toLowerCase());
  return match ? match[0] : "";
}

export function titleFromFilename(filename: string): string {
  const base = filename
    .split(/[/\\]/)
    .pop()!
    .replace(/\.[^.]+$/, "")
    .replace(/[_]+/g, " ")
    .trim();
  return (base || "Imported document").slice(0, 200);
}

function hasText(node: JSONContent): boolean {
  if (node.type === "text" && node.text?.trim()) return true;
  return (node.content ?? []).some(hasText);
}
