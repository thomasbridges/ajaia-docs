import type { JSONContent } from "@tiptap/core";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { describe, expect, it } from "vitest";
import { convertFileToDocument, titleFromFilename } from "@/server/documents/import";

const enc = (s: string) => new TextEncoder().encode(s);

/** Collect node types and mark types appearing anywhere in a doc. */
function inventory(doc: JSONContent) {
  const nodes = new Set<string>();
  const marks = new Set<string>();
  const walk = (n: JSONContent) => {
    if (n.type) nodes.add(n.type);
    n.marks?.forEach((m) => marks.add(m.type));
    n.content?.forEach(walk);
  };
  walk(doc);
  return { nodes, marks };
}

function textOf(doc: JSONContent): string {
  if (doc.type === "text") return doc.text ?? "";
  return (doc.content ?? []).map(textOf).join(" ");
}

describe("convertFileToDocument", () => {
  it("imports Markdown with headings, marks and lists intact", async () => {
    const md = [
      "# Project plan",
      "",
      "Some **bold**, *italic* and <u>underlined</u> text.",
      "",
      "## Steps",
      "",
      "- first",
      "- second",
      "",
      "1. one",
      "2. two",
    ].join("\n");

    const { title, content } = await convertFileToDocument({ name: "plan.md", bytes: enc(md) });

    expect(title).toBe("plan");
    const { nodes, marks } = inventory(content);
    expect([...nodes]).toEqual(
      expect.arrayContaining(["heading", "paragraph", "bulletList", "orderedList", "listItem"]),
    );
    expect([...marks]).toEqual(expect.arrayContaining(["bold", "italic", "underline"]));
    expect(content.content?.[0]).toMatchObject({ type: "heading", attrs: { level: 1 } });
  });

  it("imports plain text as paragraphs, escaping HTML", async () => {
    const { content } = await convertFileToDocument({
      name: "notes.txt",
      bytes: enc("Hello <b>world</b>\nsecond line\n\nNew paragraph"),
    });
    const paragraphs = content.content ?? [];
    expect(paragraphs).toHaveLength(2);
    expect(textOf(content)).toContain("Hello <b>world</b>"); // literal, not bold
    expect(inventory(content).marks.size).toBe(0);
    expect(inventory(content).nodes.has("hardBreak")).toBe(true);
  });

  it("imports .docx with headings, bold, italic, underline", async () => {
    const docx = new Document({
      sections: [
        {
          children: [
            new Paragraph({ text: "Quarterly report", heading: HeadingLevel.HEADING_1 }),
            new Paragraph({
              children: [
                new TextRun({ text: "Bold", bold: true }),
                new TextRun({ text: " and " }),
                new TextRun({ text: "italic", italics: true }),
                new TextRun({ text: " and " }),
                new TextRun({ text: "underlined", underline: {} }),
              ],
            }),
            new Paragraph({ text: "Details", heading: HeadingLevel.HEADING_2 }),
          ],
        },
      ],
    });
    const bytes = new Uint8Array(await Packer.toBuffer(docx));

    const { title, content } = await convertFileToDocument({ name: "Q3_report.docx", bytes });

    expect(title).toBe("Q3 report");
    expect(content.content?.[0]).toMatchObject({ type: "heading", attrs: { level: 1 } });
    expect(content.content?.[2]).toMatchObject({ type: "heading", attrs: { level: 2 } });
    expect([...inventory(content).marks]).toEqual(
      expect.arrayContaining(["bold", "italic", "underline"]),
    );
  });

  it("strips scripts, event handlers and javascript: links", async () => {
    const md = [
      "Safe text",
      "",
      "<script>alert('xss')</script>",
      "",
      '<img src="x" onerror="alert(1)">',
      "",
      "[click me](javascript:alert(1)) and [ok](https://example.com)",
    ].join("\n");

    const { content } = await convertFileToDocument({ name: "evil.md", bytes: enc(md) });
    const json = JSON.stringify(content);

    expect(json).not.toContain("alert");
    expect(json).not.toContain("javascript:");
    expect(json).not.toContain("onerror");
    expect(json).toContain("https://example.com");
    expect(inventory(content).nodes.has("image")).toBe(false);
  });

  it("rejects unsupported, empty, fake and binary files", async () => {
    await expect(
      convertFileToDocument({ name: "a.pdf", bytes: enc("%PDF") }),
    ).rejects.toMatchObject({ status: 400, code: "unsupported_file_type" });
    await expect(
      convertFileToDocument({ name: "a.txt", bytes: new Uint8Array() }),
    ).rejects.toMatchObject({ status: 400, code: "empty_file" });
    await expect(
      convertFileToDocument({ name: "fake.docx", bytes: enc("not a zip") }),
    ).rejects.toMatchObject({ status: 422, code: "invalid_docx" });
    await expect(
      convertFileToDocument({ name: "bin.txt", bytes: new Uint8Array([0xff, 0xfe, 0x00, 0x81]) }),
    ).rejects.toMatchObject({ status: 422, code: "invalid_text" });
    await expect(
      convertFileToDocument({ name: "blank.md", bytes: enc("   \n\n  ") }),
    ).rejects.toMatchObject({ status: 422, code: "no_text" });
  });
});

describe("titleFromFilename", () => {
  it("derives a readable title", () => {
    expect(titleFromFilename("meeting_notes.final.md")).toBe("meeting notes.final");
    expect(titleFromFilename(".md")).toBe("Imported document");
  });
});
