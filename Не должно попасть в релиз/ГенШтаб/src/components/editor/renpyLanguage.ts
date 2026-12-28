import {
  HighlightStyle,
  StreamLanguage,
  syntaxHighlighting,
  type StreamParser,
} from "@codemirror/language";
import * as pythonModes from "@codemirror/legacy-modes/mode/python";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { RENPY_BUILTINS, RENPY_KEYWORDS } from "./renpyVocabulary";

interface PythonModeConfig {
  version: number;
  extra_keywords: string[];
  extra_builtins: string[];
}

type PythonModeFactory = (config: PythonModeConfig) => StreamParser<unknown>;

// В объявлении @codemirror/legacy-modes не описан фабричный mkPython,
// хотя в JavaScript он экспортируется и используется для extra_keywords.
const mkPython = (
  pythonModes as unknown as { mkPython?: PythonModeFactory }
).mkPython;
if (!mkPython) {
  throw new Error("Не удалось загрузить подсветку Python для Ren'Py.");
}

const renpyParser = mkPython({
  version: 2,
  extra_keywords: RENPY_KEYWORDS,
  extra_builtins: RENPY_BUILTINS,
});
// Встроенный список Python-подсказок из legacy-режима заменяем собственным
// каталогом: иначе он занимает весь первый экран и прячет команды Ren'Py.
const renpyLanguageData = { ...(renpyParser.languageData ?? {}) };
delete renpyLanguageData.autocomplete;
renpyParser.languageData = renpyLanguageData;
renpyParser.name = "renpy";

export const renpyLanguage = StreamLanguage.define(renpyParser);

const highlightStyle = HighlightStyle.define([
  {
    tag: [
      tags.keyword,
      tags.controlKeyword,
      tags.operatorKeyword,
      tags.definitionKeyword,
    ],
    color: "#d9ad63",
    fontWeight: "600",
  },
  {
    tag: [tags.string, tags.special(tags.string), tags.regexp],
    color: "#9fc48a",
  },
  { tag: tags.comment, color: "#66796d", fontStyle: "italic" },
  {
    tag: [tags.number, tags.bool, tags.null, tags.atom],
    color: "#de9b72",
  },
  { tag: tags.operator, color: "#aab8ae" },
  { tag: tags.definition(tags.variableName), color: "#f0cf8c" },
  { tag: tags.function(tags.variableName), color: "#9cc8e4" },
  { tag: tags.standard(tags.variableName), color: "#86b9dc" },
  { tag: tags.special(tags.variableName), color: "#e7c17b" },
  { tag: tags.variableName, color: "#e8e4d7" },
  { tag: tags.propertyName, color: "#8fc7e8" },
  { tag: [tags.typeName, tags.className], color: "#dfc184" },
  { tag: tags.tagName, color: "#d9ad63" },
  { tag: tags.meta, color: "#c599d8" },
  { tag: tags.punctuation, color: "#8d9d92" },
  {
    tag: tags.invalid,
    color: "#e27a7a",
    textDecoration: "underline wavy",
  },
]);

export const scenarioHighlighting: Extension = syntaxHighlighting(highlightStyle);

export const scenarioEditorTheme: Extension = EditorView.theme(
  {
    "&": {
      height: "100%",
      backgroundColor: "#0c1411",
      color: "#e8e4d7",
      fontSize: "13.5px",
    },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": {
      fontFamily: "var(--mono)",
      lineHeight: "1.62",
      overflow: "auto",
    },
    ".cm-content": {
      caretColor: "#f0cf8c",
      padding: "12px 0 40px",
    },
    ".cm-line": { padding: "0 18px 0 6px" },
    ".cm-gutters": {
      backgroundColor: "#0a110e",
      color: "#516258",
      borderRight: "1px solid #1b2822",
    },
    ".cm-lineNumbers .cm-gutterElement": {
      padding: "0 12px 0 8px",
      minWidth: "46px",
    },
    ".cm-foldGutter .cm-gutterElement": { padding: "0 3px" },
    ".cm-activeLine": { backgroundColor: "rgba(255, 255, 255, 0.035)" },
    ".cm-activeLineGutter": {
      backgroundColor: "rgba(215, 173, 95, 0.075)",
      color: "#e0b96a",
    },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection":
      {
        backgroundColor: "rgba(215, 173, 95, 0.24) !important",
      },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#f0cf8c" },
    ".cm-matchingBracket": {
      backgroundColor: "rgba(105, 195, 145, 0.18)",
      outline: "1px solid rgba(105, 195, 145, 0.5)",
    },
    ".cm-nonmatchingBracket": {
      backgroundColor: "rgba(226, 122, 122, 0.2)",
    },
    ".cm-foldPlaceholder": {
      backgroundColor: "#1b2822",
      border: "1px solid #2b3b33",
      color: "#c8b98f",
    },
    ".cm-panels": {
      backgroundColor: "#111a16",
      color: "#e8e4d7",
      borderColor: "#26342e",
    },
    ".cm-panels-top": { borderBottom: "1px solid #26342e" },
    ".cm-search": {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "5px 7px",
      padding: "7px 9px",
      backgroundColor: "#111a16",
      color: "#e8e4d7",
      fontSize: "11.5px",
    },
    ".cm-search br": {
      flexBasis: "100%",
      width: "100%",
      height: "0",
      margin: "0",
    },
    ".cm-search .cm-textfield": {
      flex: "1 1 190px",
      minWidth: "150px",
      height: "26px",
      padding: "3px 8px",
      backgroundColor: "#0b120f",
      color: "#e8e4d7",
      border: "1px solid #2a3832",
      borderRadius: "4px",
      outline: "none",
      fontSize: "12px",
    },
    ".cm-search .cm-textfield:focus": {
      borderColor: "#b28d4f",
      boxShadow: "0 0 0 2px rgba(215, 173, 95, 0.12)",
    },
    ".cm-search .cm-button": {
      backgroundImage: "none",
      backgroundColor: "#1b2923",
      color: "#e8e4d7",
      border: "1px solid #2a3832",
      borderRadius: "4px",
      fontSize: "11px",
      padding: "2px 8px",
    },
    ".cm-search .cm-button:hover": {
      backgroundColor: "#24362e",
      borderColor: "#4a5c50",
    },
    ".cm-search label": {
      display: "inline-flex",
      alignItems: "center",
      gap: "3px",
      color: "#a2aea4",
      fontSize: "11px",
      whiteSpace: "nowrap",
    },
    ".cm-search button[name=close]": {
      color: "#9eaaa0",
      fontSize: "18px",
      lineHeight: "1",
      padding: "0 4px",
      cursor: "pointer",
    },
    ".cm-panel.cm-gotoLine": {
      display: "flex",
      alignItems: "center",
      gap: "7px",
      padding: "7px 9px",
      backgroundColor: "#111a16",
      fontSize: "11.5px",
    },
    ".cm-gotoLine .cm-textfield": {
      height: "26px",
      padding: "3px 8px",
      backgroundColor: "#0b120f",
      color: "#e8e4d7",
      border: "1px solid #2a3832",
      borderRadius: "4px",
      outline: "none",
    },
    ".cm-gotoLine .cm-button": {
      backgroundImage: "none",
      backgroundColor: "#1b2923",
      color: "#e8e4d7",
      border: "1px solid #2a3832",
      borderRadius: "4px",
      fontSize: "11px",
    },
    ".cm-tooltip": {
      backgroundColor: "#16211c",
      color: "#e8e4d7",
      border: "1px solid #2a3832",
      borderRadius: "6px",
      boxShadow: "0 10px 28px rgba(0, 0, 0, 0.42)",
    },
    ".cm-tooltip-autocomplete > ul": {
      fontFamily: "var(--mono)",
      fontSize: "12px",
      maxHeight: "340px",
      padding: "3px 0",
    },
    ".cm-tooltip-autocomplete > ul > li": {
      padding: "3px 8px",
      lineHeight: "1.45",
    },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
      backgroundColor: "rgba(215, 173, 95, 0.18)",
      color: "#fff8e7",
    },
    ".cm-tooltip-autocomplete .cm-completionDetail": {
      marginLeft: "8px",
      overflow: "hidden",
      color: "#89998e",
      fontFamily: "var(--mono)",
      fontSize: "10.5px",
      fontStyle: "normal",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    ".cm-tooltip-autocomplete .cm-completionIcon": {
      paddingRight: "5px",
      opacity: "0.9",
    },
    ".cm-tooltip-autocomplete .cm-completionIcon-label:after": {
      content: "'⚑'",
    },
    ".cm-tooltip-autocomplete .cm-completionIcon-screen:after": {
      content: "'▣'",
    },
    ".cm-tooltip-autocomplete .cm-completionIcon-transform:after": {
      content: "'✦'",
    },
    ".cm-tooltip-autocomplete completion-section": {
      padding: "5px 8px 2px",
      borderBottom: "1px solid #24312b",
      backgroundColor: "transparent",
      color: "#d7ad5f",
      fontFamily: "var(--sans)",
      fontSize: "10px",
      fontWeight: "600",
      letterSpacing: "0.04em",
      opacity: "1",
    },
    ".cm-tooltip.cm-completionInfo": {
      maxWidth: "420px",
      padding: "9px 11px",
      backgroundColor: "#16211c",
      color: "#dbe2d8",
      border: "1px solid #2a3832",
      borderRadius: "7px",
      boxShadow: "0 10px 28px rgba(0, 0, 0, 0.42)",
      fontFamily: "var(--sans)",
      fontSize: "11.5px",
      lineHeight: "1.5",
      whiteSpace: "pre-wrap",
    },
    ".cm-panel.cm-search [name=close]": { cursor: "pointer" },
  },
  { dark: true },
);

export const scenarioPhrases: Extension = EditorState.phrases.of({
  Find: "Найти",
  Replace: "Заменить на",
  next: "Далее",
  previous: "Назад",
  all: "Выделить все",
  "match case": "Учитывать регистр",
  regexp: "Регулярное выражение",
  "by word": "Слово целиком",
  replace: "Заменить",
  "replace all": "Заменить все",
  close: "Закрыть",
  "current match": "Текущее совпадение",
  "on line": "в строке",
  "replaced $ matches": "Заменено совпадений: $",
  "replaced match on line $": "Совпадение заменено в строке $",
  "Go to line": "Перейти к строке",
  go: "Перейти",
});
