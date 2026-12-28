export interface HexColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface ScenarioColorRange {
  from: number;
  to: number;
  color: HexColor;
}

const HEX_COLOR_AT_START =
  /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/y;

const EDITOR_BACKGROUND: [number, number, number] = [12, 20, 17];
const DARK_TEXT = "#0b1110";
const LIGHT_TEXT = "#f9f6ec";

/** Разбирает #rgb, #rgba, #rrggbb и #rrggbbaa в компоненты RGBA. */
export function parseHexColor(raw: string): HexColor | null {
  if (!raw.startsWith("#")) return null;
  const hex = raw.slice(1);
  if (![3, 4, 6, 8].includes(hex.length)) return null;
  if (!/^[0-9a-fA-F]+$/.test(hex)) return null;

  if (hex.length === 3 || hex.length === 4) {
    const r = parseInt(hex[0] + hex[0], 16);
    const g = parseInt(hex[1] + hex[1], 16);
    const b = parseInt(hex[2] + hex[2], 16);
    const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
    return { r, g, b, a };
  }
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
  return { r, g, b, a };
}

function mixWithBackground(color: HexColor): [number, number, number] {
  return [
    color.r * color.a + EDITOR_BACKGROUND[0] * (1 - color.a),
    color.g * color.a + EDITOR_BACKGROUND[1] * (1 - color.a),
    color.b * color.a + EDITOR_BACKGROUND[2] * (1 - color.a),
  ];
}

function linearChannel(value: number): number {
  const channel = value / 255;
  return channel <= 0.03928
    ? channel / 12.92
    : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function relativeLuminance(color: HexColor): number {
  const [r, g, b] = mixWithBackground(color);
  return (
    0.2126 * linearChannel(r) +
    0.7152 * linearChannel(g) +
    0.0722 * linearChannel(b)
  );
}

/** Стиль цветной плашки: цвет фона и контрастный цвет текста. */
export function colorSwatchStyle(color: HexColor): string {
  const foreground = relativeLuminance(color) < 0.4 ? LIGHT_TEXT : DARK_TEXT;
  const alpha = Number(color.a.toFixed(3));
  return [
    `background-color: rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`,
    `color: ${foreground}`,
    "padding: 1px 3px",
    "border-radius: 3px",
    "box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.2)",
    "font-weight: 600",
  ].join("; ");
}

/**
 * Находит hex-цвета только внутри строковых литералов.
 * Символ # вне строки — это комментарий Python/Ren'Py, а не цвет,
 * поэтому комментарии вроде «#def» не становятся цветными плашками.
 */
export function findScenarioColorRanges(text: string): ScenarioColorRange[] {
  const ranges: ScenarioColorRange[] = [];
  let quote: string | null = null;
  let escaped = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (quote.length === 1) {
        if (char === "\n") {
          quote = null;
          escaped = false;
          continue;
        }
        if (escaped) {
          escaped = false;
          continue;
        }
        if (char === "\\") {
          escaped = true;
          continue;
        }
        if (char === quote) {
          quote = null;
          continue;
        }
      } else if (text.startsWith(quote, index)) {
        quote = null;
        index += 2;
        continue;
      }

      if (char === "#") {
        HEX_COLOR_AT_START.lastIndex = index;
        const match = HEX_COLOR_AT_START.exec(text);
        if (match) {
          const color = parseHexColor(match[0]);
          if (color) {
            ranges.push({
              from: index,
              to: index + match[0].length,
              color,
            });
            index += match[0].length - 1;
            continue;
          }
        }
      }
      continue;
    }

    if (char === "#") {
      while (index < text.length && text[index] !== "\n") index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      const triple = text.startsWith(char.repeat(3), index);
      if (triple) {
        quote = char.repeat(3);
        index += 2;
      } else {
        quote = char;
      }
      escaped = false;
    }
  }

  return ranges;
}
