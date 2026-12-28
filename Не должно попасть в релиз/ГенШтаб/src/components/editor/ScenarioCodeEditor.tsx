import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type Ref,
} from "react";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  startCompletion,
  type CompletionSource,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentLess,
  redo,
  undo,
} from "@codemirror/commands";
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language";
import {
  gotoLine,
  highlightSelectionMatches,
  openSearchPanel,
  searchKeymap,
} from "@codemirror/search";
import { EditorState, Prec, type Extension } from "@codemirror/state";
import {
  crosshairCursor,
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
  type ViewUpdate,
} from "@codemirror/view";
import { scenarioColorSwatches } from "./scenarioColorSwatches";
import {
  insertScenarioTab,
  SCENARIO_INDENT,
} from "./scenarioTabCommand";
import {
  renpyLanguage,
  scenarioEditorTheme,
  scenarioHighlighting,
  scenarioPhrases,
} from "./renpyLanguage";

const scenarioBaseExtensions: Extension[] = [
  lineNumbers(),
  highlightActiveLineGutter(),
  highlightSpecialChars(),
  history(),
  foldGutter(),
  drawSelection(),
  dropCursor(),
  EditorState.allowMultipleSelections.of(true),
  indentOnInput(),
  syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
  bracketMatching(),
  closeBrackets(),
  autocompletion({ filterStrict: true }),
  rectangularSelection(),
  crosshairCursor(),
  highlightActiveLine(),
  highlightSelectionMatches(),
  keymap.of([
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...searchKeymap,
    ...historyKeymap,
    ...foldKeymap,
    ...completionKeymap,
  ]),
];

export function scenarioEditorExtensions(
  onUpdate: (update: ViewUpdate) => void,
  completionSource: CompletionSource,
): Extension[] {
  return [
    ...scenarioBaseExtensions,
    Prec.high(
      keymap.of([
        { key: "Mod-g", run: gotoLine },
        { key: "Tab", run: insertScenarioTab, shift: indentLess },
      ]),
    ),
    EditorState.tabSize.of(4),
    indentUnit.of(SCENARIO_INDENT),
    EditorView.contentAttributes.of({
      "aria-label": "Текст сценария",
      spellcheck: "false",
      autocapitalize: "off",
      autocorrect: "off",
    }),
    renpyLanguage,
    renpyLanguage.data.of({ autocomplete: completionSource }),
    scenarioHighlighting,
    scenarioColorSwatches,
    scenarioEditorTheme,
    scenarioPhrases,
    EditorView.updateListener.of(onUpdate),
  ];
}

export interface ScenarioCodeEditorHandle {
  focus(): void;
  openSearch(): void;
  openReplace(): void;
  openCompletions(): void;
  jumpToLine(line: number, column?: number): void;
  undo(): void;
  redo(): void;
}

interface ScenarioCodeEditorProps {
  initialState: EditorState;
}

function ScenarioCodeEditorComponent(
  { initialState }: ScenarioCodeEditorProps,
  ref: Ref<ScenarioCodeEditorHandle>,
) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const initialStateRef = useRef(initialState);
  initialStateRef.current = initialState;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const view = new EditorView({
      state: initialStateRef.current,
      parent: host,
    });
    viewRef.current = view;
    view.focus();
    const position = view.state.selection.main.head;
    view.dispatch({
      effects: EditorView.scrollIntoView(position, { y: "center" }),
    });
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      focus: () => viewRef.current?.focus(),
      openSearch: () => {
        const view = viewRef.current;
        if (!view) return;
        openSearchPanel(view);
      },
      openReplace: () => {
        const view = viewRef.current;
        if (!view) return;
        openSearchPanel(view);
        requestAnimationFrame(() => {
          view.dom
            .querySelector<HTMLInputElement>('input[name="replace"]')
            ?.focus();
        });
      },
      openCompletions: () => {
        const view = viewRef.current;
        if (!view) return;
        view.focus();
        startCompletion(view);
      },
      jumpToLine: (lineNumber, column = 1) => {
        const view = viewRef.current;
        if (!view) return;
        const lastLine = view.state.doc.lines;
        const safeLine = Math.min(Math.max(1, lineNumber), lastLine);
        const line = view.state.doc.line(safeLine);
        const offset = Math.min(Math.max(0, column - 1), line.length);
        const position = line.from + offset;
        view.dispatch({
          selection: { anchor: position },
          effects: EditorView.scrollIntoView(position, { y: "center" }),
        });
        view.focus();
      },
      undo: () => {
        const view = viewRef.current;
        if (!view) return;
        undo(view);
        view.focus();
      },
      redo: () => {
        const view = viewRef.current;
        if (!view) return;
        redo(view);
        view.focus();
      },
    }),
    [],
  );

  return <div className="editor-cm" ref={hostRef} />;
}

export const ScenarioCodeEditor = forwardRef<
  ScenarioCodeEditorHandle,
  ScenarioCodeEditorProps
>(ScenarioCodeEditorComponent);
