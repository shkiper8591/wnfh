import type { EditorState, Range } from "@codemirror/state";
import {
  Decoration,
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type ViewUpdate,
} from "@codemirror/view";
import {
  colorSwatchStyle,
  findScenarioColorRanges,
  type HexColor,
} from "../../domain/scenarioColors";

const decorationCache = new Map<string, Decoration>();

function colorDecoration(color: HexColor): Decoration {
  const key = `${color.r},${color.g},${color.b},${color.a}`;
  let decoration = decorationCache.get(key);
  if (!decoration) {
    decoration = Decoration.mark({
      class: "wnfh-color-swatch",
      attributes: { style: colorSwatchStyle(color) },
    });
    decorationCache.set(key, decoration);
  }
  return decoration;
}

function buildDecorations(state: EditorState): DecorationSet {
  const ranges: Range<Decoration>[] = [];
  for (const range of findScenarioColorRanges(state.doc.toString())) {
    ranges.push(
      colorDecoration(range.color).range(range.from, range.to),
    );
  }
  return ranges.length ? Decoration.set(ranges, true) : Decoration.none;
}

export const scenarioColorSwatches = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view.state);
    }

    update(update: ViewUpdate): void {
      if (update.docChanged) {
        this.decorations = buildDecorations(update.state);
      }
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
  },
);
