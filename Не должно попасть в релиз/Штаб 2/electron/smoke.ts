import { clipboard, type BrowserWindow } from "electron";

export interface SmokeResult {
  ok: boolean;
  checks: string[];
  error?: string;
  schemesUrl?: string;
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
      'document.querySelector(\'[data-testid="schemes-frame"]\')',
      "встроенный СхемМастер",
    );
    const schemesUrl = (await win.webContents.executeJavaScript(
      'document.querySelector(\'[data-testid="schemes-frame"]\').src',
      true,
    )) as string;
    if (!/^http:\/\/127\.0\.0\.1:\d+\/tools\/schemes\/$/.test(schemesUrl)) {
      throw new Error(`Неожиданный адрес СхемМастера: ${schemesUrl}`);
    }
    checks.push("встроенный СхемМастер");

    const marker = `wnfh-smoke-${Date.now()}`;
    await win.webContents.executeJavaScript(
      `window.hub.copyText(${JSON.stringify(marker)})`,
      true,
    );
    if ((await clipboard.readText()) !== marker) {
      throw new Error("IPC-буфер обмена не сработал.");
    }
    checks.push("IPC и буфер обмена");

    return { ok: true, checks, schemesUrl };
  } catch (error) {
    return {
      ok: false,
      checks,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
