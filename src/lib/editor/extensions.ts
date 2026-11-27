import type { Extensions, JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

/**
 * The single source of truth for the document schema.
 *
 * Imported by BOTH the browser editor and the server (file import + content
 * validation). Because imported files are parsed through exactly the schema
 * the editor uses, anything we import is guaranteed to be editable, and any
 * markup the schema doesn't know (scripts, iframes, styles, tables, images…)
 * is dropped. Must stay free of React / browser-only code.
 *
 * Tiptap v3's StarterKit already includes Bold, Italic, Underline, Strike,
 * Heading, Bullet/Ordered lists, Blockquote, Code, CodeBlock, Link, History…
 */
export const HEADING_LEVELS = [1, 2, 3] as const;

export const ALLOWED_LINK_PROTOCOLS = ["http", "https", "mailto"];

export function createBaseExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [...HEADING_LEVELS] },
      link: {
        openOnClick: false,
        autolink: true,
        protocols: ALLOWED_LINK_PROTOCOLS,
        defaultProtocol: "https",
        isAllowedUri: (url, ctx) => {
          // Only allow explicit http(s)/mailto links or relative-looking URLs
          // the default validator accepts; javascript:, data:, etc. are rejected.
          const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url.trim())?.[1]?.toLowerCase();
          if (scheme && !ALLOWED_LINK_PROTOCOLS.includes(scheme)) return false;
          return ctx.defaultValidate(url);
        },
      },
    }),
  ];
}

/** An empty document, used for new docs. Returns a fresh object each call. */
export const emptyDoc = (): JSONContent => ({ type: "doc", content: [{ type: "paragraph" }] });
