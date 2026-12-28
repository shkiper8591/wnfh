import { indentMore } from "@codemirror/commands";
import type { Command } from "@codemirror/view";

/** Отступ сценария — ровно четыре пробельных символа, без табуляции. */
export const SCENARIO_INDENT = "    ";

export const insertScenarioTab: Command = ({ state, dispatch }) => {
  if (state.selection.ranges.some((range) => !range.empty)) {
    return indentMore({ state, dispatch });
  }
  dispatch(
    state.update(state.replaceSelection(SCENARIO_INDENT), {
      scrollIntoView: true,
      userEvent: "input",
    }),
  );
  return true;
};
