import { describe, expect, it } from "vitest";
import {
  colorSwatchStyle,
  findScenarioColorRanges,
  parseHexColor,
} from "./scenarioColors";

describe("подсветка цветов в редакторе", () => {
  it("разбирает hex-цвета разной длины и с прозрачностью", () => {
    expect(parseHexColor("#fff")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseHexColor("#FF3200")).toEqual({ r: 255, g: 50, b: 0, a: 1 });

    const rgba = parseHexColor("#0f08");
    expect(rgba?.r).toBe(0);
    expect(rgba?.g).toBe(255);
    expect(rgba?.b).toBe(0);
    expect(rgba?.a).toBeCloseTo(0x88 / 255, 6);

    const alpha = parseHexColor("#04060Cb0");
    expect(alpha?.r).toBe(4);
    expect(alpha?.g).toBe(6);
    expect(alpha?.b).toBe(12);
    expect(alpha?.a).toBeCloseTo(0xb0 / 255, 6);

    expect(parseHexColor("#12")).toBeNull();
    expect(parseHexColor("#ggg")).toBeNull();
    expect(parseHexColor("FF0000")).toBeNull();
  });

  it("подбирает контрастный текст и сохраняет прозрачность фона", () => {
    const red = parseHexColor("#FF3200");
    expect(red).not.toBeNull();
    const redStyle = colorSwatchStyle(red!);
    expect(redStyle).toContain("color: #f9f6ec");
    expect(redStyle).toContain("background-color: rgba(255, 50, 0, 1)");

    const yellow = parseHexColor("#FFFF00");
    expect(colorSwatchStyle(yellow!)).toContain("color: #0b1110");

    const purple = parseHexColor("#B956FF");
    expect(colorSwatchStyle(purple!)).toContain("color: #f9f6ec");

    const periwinkle = parseHexColor("#A5A5FF");
    expect(colorSwatchStyle(periwinkle!)).toContain("color: #0b1110");

    const translucent = parseHexColor("#04060Cb0");
    expect(colorSwatchStyle(translucent!)).toContain(
      "background-color: rgba(4, 6, 12, 0.69)",
    );
  });

  it("находит цвета только внутри строк и пропускает комментарии", () => {
    const source = [
      'u"Семён", "#E1DD7D"],',
      "show bg int_dining_hall_people_day",
      "    # комментарий #FF0000 и #def",
      "    #def __missing__(self, key):",
      '    color "#fff"',
      '    text "{color=#FF97BB}Привет{/color}"',
      '    background "#04060Cb0"',
      '    other "#ggg"',
      '    color "#FF3200extra"',
      '"""',
      'multi "#FFAA00"',
      '"""',
    ].join("\n");

    const ranges = findScenarioColorRanges(source);
    expect(ranges.map((range) => source.slice(range.from, range.to))).toEqual([
      "#E1DD7D",
      "#fff",
      "#FF97BB",
      "#04060Cb0",
      "#FFAA00",
    ]);
    expect(ranges.every((range) => range.to - range.from > 1)).toBe(true);
  });
});
