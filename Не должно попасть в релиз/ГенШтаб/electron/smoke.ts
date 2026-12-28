import { clipboard, type BrowserWindow } from "electron";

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

export async function runSmoke(win: BrowserWindow): Promise<SmokeResult> {
  const checks: string[] = [];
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
  }
}
