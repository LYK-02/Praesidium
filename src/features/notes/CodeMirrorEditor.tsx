import { useEffect, useRef } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  markdown,
  markdownKeymap,
  markdownLanguage,
} from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { searchKeymap } from "@codemirror/search";
import { EditorState } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";

interface CodeMirrorEditorProps {
  docKey: string;
  value: string;
  readOnly?: boolean;
  ariaLabel?: string;
  onChange: (nextValue: string) => void;
  onSave?: () => void;
}

const praesidiumEditorTheme = EditorView.theme(
  {
    "&": {
      height: "100%",
      backgroundColor: "var(--bg)",
      color: "var(--text)",
      fontFamily: "var(--font-mono)",
      fontSize: "13px",
      lineHeight: "1.6",
    },
    ".cm-scroller": {
      overflow: "auto",
      fontFamily: "var(--font-mono)",
    },
    ".cm-content": {
      padding: "16px 0",
      caretColor: "var(--accent)",
    },
    ".cm-line": {
      padding: "0 16px",
    },
    ".cm-gutters": {
      backgroundColor: "var(--surface)",
      color: "var(--muted)",
      borderRight: "1px solid var(--border)",
      minWidth: "40px",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(255, 255, 255, 0.03)",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "var(--raised)",
      color: "var(--grey)",
    },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
      backgroundColor: "rgba(157, 180, 255, 0.2)",
    },
    ".cm-cursor": {
      borderLeftColor: "var(--accent)",
    },
    "&.cm-focused": {
      outline: "none",
    },
    ".cm-placeholder": {
      color: "var(--muted)",
    },
  },
  { dark: true },
);

const praesidiumHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: "var(--text)", fontWeight: "600" },
  { tag: tags.strong, color: "var(--text)", fontWeight: "600" },
  { tag: tags.emphasis, color: "var(--light)", fontStyle: "italic" },
  { tag: tags.link, color: "var(--accent)", textDecoration: "underline" },
  { tag: tags.url, color: "var(--accent)" },
  { tag: tags.monospace, color: "var(--light)" },
  { tag: tags.quote, color: "var(--grey)" },
  { tag: tags.meta, color: "var(--grey)" },
  { tag: tags.processingInstruction, color: "var(--grey)" },
]);

/** Calm dark CodeMirror 6 Markdown editor bound to Praesidium design tokens. */
export function CodeMirrorEditor({
  docKey,
  value,
  readOnly = false,
  ariaLabel = "Markdown note editor",
  onChange,
  onSave,
}: CodeMirrorEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const initialValueRef = useRef(value);

  useEffect(() => {
    onChangeRef.current = onChange;
    onSaveRef.current = onSave;
  }, [onChange, onSave]);

  const buildState = (initialDoc: string) =>
    EditorState.create({
      doc: initialDoc,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        EditorView.lineWrapping,
        markdown({ base: markdownLanguage }),
        syntaxHighlighting(praesidiumHighlightStyle),
        praesidiumEditorTheme,
        placeholder("Write Markdown notes…"),
        EditorState.readOnly.of(readOnly),
        EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
        keymap.of([
          {
            key: "Mod-s",
            run: () => {
              onSaveRef.current?.();
              return true;
            },
          },
          ...markdownKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

  // Re-initialize EditorState when `docKey` or `readOnly` changes so undo history resets between notes/reloads.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }

    const view = new EditorView({
      state: buildState(initialValueRef.current),
      parent: host,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Rebuild cleanly per document key / read-only boundary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey, readOnly, ariaLabel]);

  // Keep external programmatic value replacements synchronized within the same `docKey`.
  useEffect(() => {
    initialValueRef.current = value;
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return (
    <div
      ref={hostRef}
      className="codemirror-host"
      data-testid="codemirror-host"
    />
  );
}
