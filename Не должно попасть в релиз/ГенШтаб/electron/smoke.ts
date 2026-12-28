import { clipboard, type BrowserWindow } from "electron";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

export interface SmokeResult {
  ok: boolean;
  checks: string[];
  error?: string;
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitFor(
  win: BrowserWindow,
  expression: string,
  label: string,
  timeoutMs = 20_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const ready = await win.webContents.executeJavaScript(
        `Boolean(${expression})`,
        true,
      );
      if (ready) return;
    } catch {
      // Страница могла ещё не перезагрузить модуль после смены маршрута.
    }
    await sleep(100);
  }
  throw new Error(`Таймаут ожидания: ${label}`);
}

async function text(win: BrowserWindow): Promise<string> {
  return (await win.webContents.executeJavaScript(
    "document.body.innerText",
    true,
  )) as string;
}

async function navigate(win: BrowserWindow, hash: string): Promise<void> {
  await win.webContents.executeJavaScript(
    `location.hash = ${JSON.stringify(hash)}; true`,
    true,
  );
}

export async function runSmoke(
  win: BrowserWindow,
  modDir: string,
): Promise<SmokeResult> {
  const checks: string[] = [];
  const fixtureName = `__genshtab_smoke_${process.pid}.rpy`;
  const fixturePath = path.join(modDir, "scripts", fixtureName);
  const wordsFixtureName = `__genshtab_smoke_words_${process.pid}.rpy`;
  const wordsFixturePath = path.join(modDir, "scripts", wordsFixtureName);
  writeFileSync(
    fixturePath,
    [
      "label genshtab_smoke:",
      '    "Начальный текст"',
      '    $ color_hex = "#FF3200"',
      "    return",
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(
    wordsFixturePath,
    ["label genshtab_words:", "    pass", ""].join("\n"),
    "utf8",
  );
  try {
    await waitFor(
      win,
      'document.querySelector(\'[data-testid="overview-page"]\')',
      "обзор",
    );
    const overview = await text(win);
    if (!overview.includes("Схема мода") || !overview.includes("Проверка сценариев")) {
      throw new Error("На обзоре нет обязательных блоков.");
    }
    checks.push("обзор и живые метрики");

    await navigate(win, "#/kb");
    await waitFor(
      win,
      'document.querySelector(\'[data-testid="knowledge-page"]\')',
      "база знаний",
    );
    const knowledge = await text(win);
    if (!knowledge.includes("wnfh_set_time")) {
      throw new Error("В базе знаний не отрисованы функции.");
    }
    checks.push("база знаний");

    await navigate(win, "#/builder/wnfh_set_time");
    await waitFor(
      win,
      'document.querySelector(\'[data-testid="builder-page"]\') && document.body.innerText.includes("$ wnfh_set_time()")',
      "конструктор",
    );
    checks.push("конструктор и готовый вызов");

    await navigate(win, "#/audit");
    await waitFor(
      win,
      'document.querySelector(\'[data-testid="audit-issues"]\')',
      "проверка сценария",
    );
    const audit = await text(win);
    if (!audit.includes("Замечания")) {
      throw new Error("Проверка сценария не показала список замечаний.");
    }
    checks.push("проверка сценария");

    await navigate(win, "#/editor");
    await waitFor(
      win,
      'document.querySelector(\'[data-testid="editor-page"]\') && document.querySelector(\'[data-testid="scenario-file"][data-path="config/wnfh_MAIN_FILE.rpy"]\')',
      "редактор сценариев",
    );
    const scenarioCount = (await win.webContents.executeJavaScript(
      `window.hub.scenarioTree().then(function walk(entries) {
        return entries.reduce(function (sum, entry) {
          if (entry.type === "file") return sum + 1;
          return sum + (entry.children ? walk(entry.children) : 0);
        }, 0);
      })`,
      true,
    )) as number;
    if (scenarioCount < 50) {
      throw new Error(
        `Редактор не увидел сценарии: найдено файлов ${scenarioCount}.`,
      );
    }
    const indexedSymbols = (await win.webContents.executeJavaScript(
      `window.hub.scenarioSymbols().then((symbols) =>
        symbols.map((symbol) => symbol.kind + ":" + symbol.name),
      )`,
      true,
    )) as string[];
    if (
      indexedSymbols.length < 20 ||
      !indexedSymbols.includes("label:wnfh_main") ||
      !indexedSymbols.includes("function:wnfh_set_time")
    ) {
      throw new Error(
        `Индекс подсказок неполон: ${indexedSymbols.slice(0, 30).join(", ")}`,
      );
    }
    await win.webContents.executeJavaScript(
      `document.querySelector('[data-testid="scenario-file"][data-path="config/wnfh_MAIN_FILE.rpy"]').click(); true`,
      true,
    );
    await waitFor(
      win,
      'document.querySelector(".cm-editor .cm-content") && document.querySelector(".cm-content").textContent.includes("wnfh_main") && document.querySelector(".cm-lineNumbers")',
      "открытый сценарий в CodeMirror",
    );
    const editorInfo = (await win.webContents.executeJavaScript(
      `(() => {
        const editor = document.querySelector(".cm-editor");
        const stage = document.querySelector(".editor-stage");
        const sidebar = document.querySelector(".editor-sidebar");
        const stageRect = stage ? stage.getBoundingClientRect() : null;
        const sidebarRect = sidebar ? sidebar.getBoundingClientRect() : null;
        return {
          highlighted: editor ? editor.querySelectorAll(".cm-line span").length : 0,
          tabs: document.querySelectorAll(".editor-tab").length,
          activeTab: document.querySelector(".editor-tab.is-active .editor-tab-name")?.textContent || "",
          stage: stageRect
            ? { width: Math.round(stageRect.width), height: Math.round(stageRect.height) }
            : null,
          sidebar: sidebarRect
            ? { width: Math.round(sidebarRect.width), height: Math.round(sidebarRect.height) }
            : null,
        };
      })()`,
      true,
    )) as {
      highlighted: number;
      tabs: number;
      activeTab: string;
      stage: { width: number; height: number } | null;
      sidebar: { width: number; height: number } | null;
    };
    if (
      editorInfo.highlighted < 3 ||
      editorInfo.tabs < 1 ||
      editorInfo.activeTab !== "wnfh_MAIN_FILE.rpy" ||
      !editorInfo.stage ||
      editorInfo.stage.width < 500 ||
      editorInfo.stage.height < 300 ||
      !editorInfo.sidebar ||
      editorInfo.sidebar.width < 180
    ) {
      throw new Error(
        `Редактор отрисован не полностью: ${JSON.stringify(editorInfo)}`,
      );
    }

    await win.webContents.executeJavaScript(
      `document.querySelector('button[aria-label="Найти в сценарии"]').click(); true`,
      true,
    );
    await waitFor(
      win,
      'document.querySelector(".cm-search") && document.querySelector(".cm-search input").getAttribute("placeholder") === "Найти"',
      "поиск по открытому сценарию",
    );
    await win.webContents.executeJavaScript(
      `document.querySelector(".cm-search button[name=close]").click(); true`,
      true,
    );
    checks.push("редактор сценариев: дерево, вкладка, подсветка и поиск");

    await win.webContents.executeJavaScript(
      `document.querySelector('[data-testid="editor-open-file"]').click(); true`,
      true,
    );
    await waitFor(
      win,
      'document.querySelector(\'input[aria-label="Быстрый поиск сценария"]\') && document.querySelectorAll(\'[data-testid="quick-open-file"]\').length > 20',
      "быстрое открытие файла",
    );
    await win.webContents.executeJavaScript(
      `document.querySelector('[data-testid="quick-open-file"][data-path=${JSON.stringify(fixtureName)}]').click(); true`,
      true,
    );
    await waitFor(
      win,
      `document.querySelector(".editor-tab.is-active .editor-tab-name")?.textContent === ${JSON.stringify(fixtureName)} && document.querySelector(".cm-content")?.textContent.includes("Начальный текст")`,
      "временный сценарий для проверки сохранения",
    );
    checks.push("редактор сценариев: быстрое открытие");

    await waitFor(
      win,
      'document.querySelector(".cm-content .wnfh-color-swatch")?.textContent === "#FF3200"',
      "цветовая плашка hex-цвета",
    );
    const swatchStyle = (await win.webContents.executeJavaScript(
      `(() => {
        const swatch = document.querySelector(".cm-content .wnfh-color-swatch");
        if (!swatch) return null;
        const style = getComputedStyle(swatch);
        return {
          backgroundColor: style.backgroundColor,
          color: style.color,
        };
      })()`,
      true,
    )) as { backgroundColor: string; color: string } | null;
    if (
      !swatchStyle ||
      !swatchStyle.backgroundColor.includes("255, 50, 0") ||
      !swatchStyle.color.includes("249, 246, 236")
    ) {
      throw new Error(
        `Цветная плашка отрисована неверно: ${JSON.stringify(swatchStyle)}`,
      );
    }
    checks.push("редактор сценариев: подсветка hex-цветов");

    await win.webContents.executeJavaScript(
      `(() => {
        const content = document.querySelector(".cm-content");
        content.focus();
        return true;
      })()`,
      true,
    );
    win.webContents.insertText("wnfh_se");
    await waitFor(
      win,
      'document.querySelector(".cm-tooltip-autocomplete") && Array.from(document.querySelectorAll(".cm-tooltip-autocomplete li")).some((item) => item.querySelector(".cm-completionLabel")?.textContent === "wnfh_set_time") && document.querySelector(".cm-tooltip-autocomplete").textContent.includes("Функции мода")',
      "всплывающие подсказки функций мода",
    );
    await win.webContents.executeJavaScript(
      `(() => {
        const item = Array.from(document.querySelectorAll(".cm-tooltip-autocomplete li")).find((option) => option.querySelector(".cm-completionLabel")?.textContent === "wnfh_set_time");
        if (!item) return false;
        item.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
        return true;
      })()`,
      true,
    );
    await waitFor(
      win,
      'document.querySelector(".cm-content")?.textContent.includes("$ wnfh_set_time()") && !document.querySelector(\'[data-testid="editor-save"]\').disabled',
      "подстановка функции мода",
    );
    await waitFor(
      win,
      '!document.querySelector(\'[data-testid="editor-save"]\').disabled && document.querySelector(".editor-tab.is-active .editor-tab-dirty")',
      "несохранённая правка в редакторе",
    );
    await win.webContents.executeJavaScript(
      `document.querySelector('[data-testid="editor-save"]').click(); true`,
      true,
    );
    await waitFor(
      win,
      'document.querySelector(\'[data-testid="editor-save"]\').disabled && document.querySelector(".editor-statusbar")?.textContent.includes("Сохранено в")',
      "сохранение сценария в .rpy",
    );
    if (!readFileSync(fixturePath, "utf8").includes("$ wnfh_set_time()")) {
      throw new Error("Подставленная функция не попала в файл после сохранения.");
    }
    await win.webContents.executeJavaScript(
      `document.querySelector('button[aria-label="Показать подсказки"]').click(); true`,
      true,
    );
    await waitFor(
      win,
      'document.querySelector(".cm-tooltip-autocomplete")',
      "всплывающий список подсказок",
    );
    const completionPopup = (await win.webContents.executeJavaScript(
      `(() => {
        const popup = document.querySelector(".cm-tooltip-autocomplete");
        return popup ? popup.textContent : "";
      })()`,
      true,
    )) as string;
    if (
      !completionPopup.includes("label") ||
      !completionPopup.includes("wnfh_set_time") ||
      !completionPopup.includes("Ren’Py")
    ) {
      throw new Error(
        `Список подсказок не содержит ожидаемых пунктов: ${completionPopup.slice(0, 500)}`,
      );
    }
    checks.push(
      "редактор сценариев: автодополнение Ren’Py и функций, сохранение .rpy",
    );

    await win.webContents.executeJavaScript(
      `document.querySelector('[data-testid="editor-open-file"]').click(); true`,
      true,
    );
    await waitFor(
      win,
      `document.querySelector('[data-testid="quick-open-file"][data-path=${JSON.stringify(wordsFixtureName)}]')`,
      "второй временный сценарий для проверки слов",
    );
    await win.webContents.executeJavaScript(
      `document.querySelector('[data-testid="quick-open-file"][data-path=${JSON.stringify(wordsFixtureName)}]').click(); true`,
      true,
    );
    await waitFor(
      win,
      `document.querySelector(".editor-tab.is-active .editor-tab-name")?.textContent === ${JSON.stringify(wordsFixtureName)} && document.querySelector(".cm-content")?.textContent.includes("genshtab_words")`,
      "открытие сценария для словарного автодополнения",
    );
    await win.webContents.executeJavaScript(
      `document.querySelector(".cm-content").focus(); true`,
      true,
    );
    await win.webContents.executeJavaScript(
      `(() => {
        const content = document.querySelector(".cm-content");
        content.dispatchEvent(new KeyboardEvent("keydown", {
          key: "Tab",
          code: "Tab",
          keyCode: 9,
          which: 9,
          bubbles: true,
          cancelable: true,
        }));
        return true;
      })()`,
      true,
    );
    await waitFor(
      win,
      'document.querySelector(".cm-content")?.textContent.startsWith("    label genshtab_words") && !document.querySelector(".cm-content")?.textContent.includes("\\t")',
      "Tab вставляет четыре пробела",
    );
    checks.push("редактор сценариев: Tab вставляет четыре пробела");

    win.webContents.insertText("int");
    await waitFor(
      win,
      'document.querySelector(".cm-tooltip-autocomplete") && document.querySelector(".cm-tooltip-autocomplete").textContent.includes("int_dining_hall_people_day") && document.querySelector(".cm-tooltip-autocomplete").textContent.includes("Слова из текста")',
      "словарное автодополнение по началу слова",
    );
    const wordPopupText = (await win.webContents.executeJavaScript(
      `document.querySelector(".cm-tooltip-autocomplete").textContent`,
      true,
    )) as string;
    if (wordPopupText.includes("AddLove_points")) {
      throw new Error(
        "При вводе int показано слово, где int встречается в середине.",
      );
    }
    await win.webContents.executeJavaScript(
      `(() => {
        const item = Array.from(document.querySelectorAll(".cm-tooltip-autocomplete li")).find((option) => option.querySelector(".cm-completionLabel")?.textContent === "int_dining_hall_people_day");
        if (!item) return false;
        item.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
        return true;
      })()`,
      true,
    );
    await waitFor(
      win,
      'document.querySelector(".cm-content")?.textContent.includes("int_dining_hall_people_day") && !document.querySelector(\'[data-testid="editor-save"]\').disabled',
      "подстановка слова из текста",
    );
    checks.push("редактор сценариев: слова из текста по началу слова");

    await navigate(win, "#/schemes");
    await waitFor(
      win,
      'document.querySelector(\'[data-testid="schemaster-page"]\') && document.querySelector(\'[data-testid="scheme-viewport"]\') && document.querySelectorAll(".scheme-node").length > 0',
      "нативный СхемМастер",
    );
    const schemaster = (await win.webContents.executeJavaScript(
      `(() => {
        const page = document.querySelector('[data-testid="schemaster-page"]');
        if (!page) return null;
        return {
          text: page.innerText,
          nodes: page.querySelectorAll('.scheme-node').length,
          days: page.querySelectorAll('.scheme-day-menu .ant-menu-item').length,
          iframes: page.querySelectorAll('iframe').length,
        };
      })()`,
      true,
    )) as {
      text: string;
      nodes: number;
      days: number;
      iframes: number;
    } | null;
    if (!schemaster) throw new Error("Страница СхемМастера не отрисована.");
    if (schemaster.iframes !== 0) {
      throw new Error("Встроенный редактор всё ещё использует iframe.");
    }
    const pageText = schemaster.text.toLowerCase();
    const missing = ["СхемМастер", "Дни", "Свойства"].filter(
      (label) => !pageText.includes(label.toLowerCase()),
    );
    if (missing.length > 0) {
      throw new Error(
        `В нативном СхемМастере нет обязательных разделов: ${missing.join(", ")}.`,
      );
    }
    if (schemaster.nodes < 1 || schemaster.days < 1) {
      throw new Error("На поле СхемМастера не отрисованы дни или узлы.");
    }
    const layout = (await win.webContents.executeJavaScript(
      `(() => {
        const page = document.querySelector('[data-testid="schemaster-page"]');
        const box = (selector) => {
          const element = page && page.querySelector(selector);
          if (!element) return null;
          const rect = element.getBoundingClientRect();
          return { width: Math.round(rect.width), height: Math.round(rect.height) };
        };
        return {
          viewport: box('[data-testid="scheme-viewport"]'),
          days: box('.scheme-days'),
          side: box('.scheme-side'),
        };
      })()`,
      true,
    )) as {
      viewport: { width: number; height: number } | null;
      days: { width: number; height: number } | null;
      side: { width: number; height: number } | null;
    };
    if (
      !layout.viewport ||
      layout.viewport.width < 280 ||
      layout.viewport.height < 200 ||
      !layout.days ||
      layout.days.width < 120 ||
      !layout.side ||
      layout.side.width < 200
    ) {
      throw new Error(
        `Нарушена раскладка СхемМастера: ${JSON.stringify(layout)}`,
      );
    }
    checks.push("нативный СхемМастер");

    await win.webContents.executeJavaScript(
      `(() => {
        const node = document.querySelector('.scheme-node');
        if (!node) return false;
        node.dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true, button: 0, pointerId: 77, clientX: 10, clientY: 10,
        }));
        window.dispatchEvent(new PointerEvent('pointerup', {
          bubbles: true, button: 0, pointerId: 77, clientX: 10, clientY: 10,
        }));
        return true;
      })()`,
      true,
    );
    await waitFor(
      win,
      'document.querySelector(\'input[aria-label="Заголовок блока"]\')',
      "свойства выбранного блока",
    );
    checks.push("выбор блока и свойства");

    const marker = `wnfh-smoke-${Date.now()}`;
    await win.webContents.executeJavaScript(
      `window.hub.copyText(${JSON.stringify(marker)})`,
      true,
    );
    if ((await clipboard.readText()) !== marker) {
      throw new Error("IPC-буфер обмена не сработал.");
    }
    checks.push("IPC и буфер обмена");

    return { ok: true, checks };
  } catch (error) {
    return {
      ok: false,
      checks,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    rmSync(fixturePath, { force: true });
    rmSync(wordsFixturePath, { force: true });
  }
}
