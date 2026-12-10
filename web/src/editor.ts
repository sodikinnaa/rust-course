import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { rust } from '@codemirror/lang-rust';
import { HighlightStyle, bracketMatching, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

export interface EditorHandle {
  getCode(): string;
  /** Replace the document. `resetHistory` stops Undo from reaching into the previous lesson. */
  setCode(code: string, opts?: { resetHistory?: boolean }): void;
  focus(): void;
}

export interface EditorOptions {
  onChange(code: string): void;
  onRun(): void;
  onSubmit(): void;
}

// Same palette as the highlighted code blocks in the lesson text (styles.css .hljs-*).
const palette = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword, t.operatorKeyword], color: '#8fb4ff' },
  { tag: [t.string, t.character], color: '#b8dd8e' },
  { tag: [t.number, t.bool, t.null], color: '#f4b574' },
  { tag: [t.lineComment, t.blockComment], color: '#7886a6', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.function(t.variableName))], color: '#e9c985' },
  { tag: [t.typeName, t.className, t.namespace], color: '#7fd1d9' },
  { tag: [t.macroName, t.attributeName, t.meta], color: '#c6a1f0' },
  { tag: [t.operator, t.punctuation], color: '#9fb0d4' },
  { tag: [t.propertyName], color: '#cfd8ee' },
]);

const theme = EditorView.theme(
  {
    '&': { height: '100%', backgroundColor: 'var(--editor-bg)', color: 'var(--editor-fg)' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: 'var(--font-code)', fontSize: '14px', lineHeight: '1.7', overflow: 'auto' },
    '.cm-content': { padding: '12px 0', caretColor: '#f4c76b' },
    '.cm-line': { padding: '0 16px 0 6px' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#f4c76b', borderLeftWidth: '2px' },
    '.cm-gutters': { backgroundColor: 'transparent', color: '#566384', border: 'none' },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 8px 0 14px', minWidth: '34px' },
    '.cm-activeLine': { backgroundColor: 'rgba(143, 180, 255, 0.07)' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent', color: '#b5c3e6' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: '#2c3d6b !important' },
    '.cm-matchingBracket': { backgroundColor: 'rgba(143, 180, 255, 0.22)', outline: 'none' },
  },
  { dark: true },
);

export function createEditor(parent: HTMLElement, opts: EditorOptions): EditorHandle {
  const extensions = [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    drawSelection(),
    history(),
    indentUnit.of('    '),
    EditorState.tabSize.of(4),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    rust(),
    syntaxHighlighting(palette),
    theme,
    keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          opts.onRun();
          return true;
        },
      },
      {
        key: 'Mod-Shift-Enter',
        run: () => {
          opts.onSubmit();
          return true;
        },
      },
      // Tab indents, so give keyboard users a way out of the editor.
      {
        key: 'Escape',
        run: (view) => {
          view.contentDOM.blur();
          return true;
        },
      },
      indentWithTab,
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...historyKeymap,
    ]),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) opts.onChange(u.state.doc.toString());
    }),
    EditorView.contentAttributes.of({
      'aria-label': 'Rust code editor. Press Escape, then Tab, to leave the editor.',
      spellcheck: 'false',
      autocorrect: 'off',
      autocapitalize: 'off',
    }),
  ];

  const view = new EditorView({ parent, state: EditorState.create({ doc: '', extensions }) });

  return {
    getCode: () => view.state.doc.toString(),
    setCode(code, o) {
      if (o?.resetHistory) {
        view.setState(EditorState.create({ doc: code, extensions }));
      } else {
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code } });
      }
    },
    focus: () => view.focus(),
  };
}
