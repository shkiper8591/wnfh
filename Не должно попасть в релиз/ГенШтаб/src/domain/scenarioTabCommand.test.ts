import { indentUnit } from "@codemirror/language";
import { EditorState, type Transaction } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { describe, expect, it } from "vitest";
import {
  insertScenarioTab,
  SCENARIO_INDENT,
} from "../components/editor/scenarioTabCommand";

function pressTab(state: EditorState): {
  handled: boolean;
  next: EditorState | null;
} {
  let next: EditorState | null = null;
  const view = {
    state,
    dispatch: (transaction: Transaction) => {
      next = transaction.state;
    },
  } as unknown as EditorView;
  return { handled: insertScenarioTab(view), next };
}

describe("отступы редактора сценариев", () => {
  it("константа отступа — ровно четыре пробела без табуляции", () => {
    expect(SCENARIO_INDENT).toBe("    ");
    expect(SCENARIO_INDENT).not.toContain("\t");
    expect(SCENARIO_INDENT).toHaveLength(4);
  });

  it("Tab вставляет четыре пробела в позицию курсора", () => {
    const start = EditorState.create({ doc: "line" });
    const atStart = pressTab(start);
    expect(atStart.handled).toBe(true);
    expect(atStart.next?.doc.toString()).toBe("    line");
    expect(atStart.next?.doc.toString()).not.toContain("\t");

    const middle = EditorState.create({
      doc: "ab",
      selection: { anchor: 1 },
    });
    const inserted = pressTab(middle);
    expect(inserted.next?.doc.toString()).toBe("a    b");
  });

  it("Tab с выделением сдвигает строки на четыре пробела", () => {
    const state = EditorState.create({
      doc: "one\ntwo",
      selection: { anchor: 0, head: 7 },
      extensions: [indentUnit.of(SCENARIO_INDENT)],
    });
    const result = pressTab(state);
    expect(result.handled).toBe(true);
    expect(result.next?.doc.toString()).toBe("    one\n    two");
    expect(result.next?.doc.toString()).not.toContain("\t");
  });
});
