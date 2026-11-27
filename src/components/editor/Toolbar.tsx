"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import type { ReactNode } from "react";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? "⌘" : "Ctrl+";

type Block = "paragraph" | "h1" | "h2" | "h3";

export function Toolbar({ editor }: { editor: Editor }) {
  // Tiptap v3 doesn't re-render on every transaction; subscribe to just what we display.
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      block: (e.isActive("heading", { level: 1 })
        ? "h1"
        : e.isActive("heading", { level: 2 })
          ? "h2"
          : e.isActive("heading", { level: 3 })
            ? "h3"
            : "paragraph") as Block,
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();

  function setBlock(block: Block) {
    if (block === "paragraph") chain().setParagraph().run();
    else
      chain()
        .setHeading({ level: Number(block[1]) as 1 | 2 | 3 })
        .run();
  }

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 shadow-sm"
    >
      <select
        aria-label="Text style"
        value={s.block}
        onChange={(e) => setBlock(e.target.value as Block)}
        className="h-8 rounded-md border border-transparent bg-transparent px-2 text-sm hover:bg-slate-100 focus:border-blue-400 focus:outline-none"
      >
        <option value="paragraph">Normal text</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
      </select>

      <Divider />

      <ToolButton
        label="Bold"
        shortcut={`${mod}B`}
        active={s.bold}
        onClick={() => chain().toggleBold().run()}
      >
        <span className="font-bold">B</span>
      </ToolButton>
      <ToolButton
        label="Italic"
        shortcut={`${mod}I`}
        active={s.italic}
        onClick={() => chain().toggleItalic().run()}
      >
        <span className="font-serif italic">I</span>
      </ToolButton>
      <ToolButton
        label="Underline"
        shortcut={`${mod}U`}
        active={s.underline}
        onClick={() => chain().toggleUnderline().run()}
      >
        <span className="underline">U</span>
      </ToolButton>

      <Divider />

      <ToolButton
        label="Bulleted list"
        shortcut={`${mod}Shift+8`}
        active={s.bulletList}
        onClick={() => chain().toggleBulletList().run()}
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
          <circle cx="4" cy="5" r="1.5" />
          <circle cx="4" cy="10" r="1.5" />
          <circle cx="4" cy="15" r="1.5" />
          <rect x="8" y="4" width="10" height="2" rx="1" />
          <rect x="8" y="9" width="10" height="2" rx="1" />
          <rect x="8" y="14" width="10" height="2" rx="1" />
        </svg>
      </ToolButton>
      <ToolButton
        label="Numbered list"
        shortcut={`${mod}Shift+7`}
        active={s.orderedList}
        onClick={() => chain().toggleOrderedList().run()}
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
          <text x="1" y="7" fontSize="6" fontWeight="700">
            1
          </text>
          <text x="1" y="12.5" fontSize="6" fontWeight="700">
            2
          </text>
          <text x="1" y="18" fontSize="6" fontWeight="700">
            3
          </text>
          <rect x="8" y="4" width="10" height="2" rx="1" />
          <rect x="8" y="9" width="10" height="2" rx="1" />
          <rect x="8" y="14" width="10" height="2" rx="1" />
        </svg>
      </ToolButton>

      <Divider />

      <ToolButton
        label="Undo"
        shortcut={`${mod}Z`}
        disabled={!s.canUndo}
        onClick={() => chain().undo().run()}
      >
        ↶
      </ToolButton>
      <ToolButton
        label="Redo"
        shortcut={isMac ? "⌘Shift+Z" : "Ctrl+Y"}
        disabled={!s.canRedo}
        onClick={() => chain().redo().run()}
      >
        ↷
      </ToolButton>
    </div>
  );
}

function ToolButton({
  label,
  shortcut,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  shortcut: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={`${label} (${shortcut})`}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the editor's selection when clicking a toolbar button.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`grid h-8 min-w-8 place-items-center rounded-md px-1.5 text-sm transition disabled:opacity-40 ${
        active ? "bg-blue-100 text-blue-800" : "text-slate-700 hover:bg-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span aria-hidden className="mx-1 h-5 w-px bg-slate-200" />;
}
