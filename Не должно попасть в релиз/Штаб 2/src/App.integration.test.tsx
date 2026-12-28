// @vitest-environment jsdom

import { StrictMode } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { rmSync } from "node:fs";
import path from "node:path";
import { App as AntdApp, ConfigProvider } from "antd";
import ruRU from "antd/locale/ru_RU";
import { HashRouter } from "react-router-dom";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { App } from "./App";
import { HubProvider } from "./app/HubContext";
import { appTheme } from "./theme";
import {
  fetchJson,
  findWorkspaceRoot,
  startBackend,
  workspacePaths,
  type Backend,
} from "../electron/backend";
import type { HubBridge } from "../shared/bridge";

let backend: Backend | undefined;
let root: Root | undefined;
let container: HTMLDivElement | undefined;
let copied = "";

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function installBrowserStubs(): void {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
  class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver =
    ResizeObserverStub;
  (window as unknown as { scrollTo: unknown }).scrollTo = () => undefined;
  (
    globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
}

async function waitFor<T>(
  check: () => T | null | undefined,
  label: string,
  timeoutMs = 30_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = check();
    if (value) return value;
    await act(async () => {
      await sleep(30);
    });
  }
  throw new Error(`Таймаут ожидания: ${label}`);
}

function menuItem(label: string): HTMLElement {
  const item = Array.from(
    document.querySelectorAll<HTMLElement>(".ant-menu-item"),
  ).find((element) => element.textContent?.includes(label));
  if (!item) throw new Error(`Не найден пункт меню «${label}»`);
  return item;
}

function setFieldValue(element: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  setter?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("интерфейс React + Ant Design", () => {
  beforeAll(async () => {
    installBrowserStubs();
    const workspace = findWorkspaceRoot([process.cwd()]);
    if (!workspace) throw new Error("Не найдена мастерская мода.");
    const paths = workspacePaths(workspace);
    rmSync(".tmp-ui-backend.log", { force: true });
    backend = await startBackend({
      hubApp: path.resolve(
        workspace,
        "Не должно попасть в релиз",
        "Штаб",
        "app.py",
      ),
      modDir: paths.modDir,
      projectPath: paths.projectPath,
      logPath: path.resolve(".tmp-ui-backend.log"),
      timeoutMs: 30_000,
    });
    const baseUrl = backend.url;
    window.hub = {
      bootstrap: () => fetchJson(baseUrl, "api/hub/bootstrap", 60_000),
      audit: () => fetchJson(baseUrl, "api/hub/audit", 60_000),
      status: () => fetchJson(baseUrl, "api/hub/status", 30_000),
      schemesUrl: async () => `${baseUrl}tools/schemes/`,
      copyText: async (text: string) => {
        copied = text;
      },
    } satisfies HubBridge;

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(
        <StrictMode>
          <ConfigProvider locale={ruRU} theme={appTheme}>
            <AntdApp>
              <HashRouter>
                <HubProvider>
                  <App />
                </HubProvider>
              </HashRouter>
            </AntdApp>
          </ConfigProvider>
        </StrictMode>,
      );
    });
  }, 60_000);

  afterAll(async () => {
    if (root) await act(async () => root?.unmount());
    backend?.stop();
    container?.remove();
    rmSync(".tmp-ui-backend.log", { force: true });
  });

  it("проходит обзор, поиск, карточку, конструктор, проверку и схемы", async () => {
    await waitFor(
      () => document.querySelector('[data-testid="overview-page"]'),
      "обзор",
      40_000,
    );
    const overviewText = document.body.textContent ?? "";
    expect(overviewText).toContain("Схема мода");
    expect(overviewText).toContain("Проверка сценариев");
    expect(overviewText).toContain("Функции");

    await act(async () => menuItem("База знаний").click());
    await waitFor(
      () => document.querySelector('[data-testid="knowledge-page"]'),
      "база знаний",
    );

    const search = await waitFor(
      () =>
        document.querySelector<HTMLInputElement>(
          'input[aria-label="Поиск по базе знаний"]',
        ),
      "поле поиска",
    );
    await act(async () => setFieldValue(search, "wnfh_set_time"));
    const card = await waitFor(
      () =>
        document.querySelector<HTMLElement>(
          '.entry-card[aria-label="Открыть: wnfh_set_time"]',
        ),
      "результат поиска",
    );
    await act(async () => card.click());
    await waitFor(
      () => document.querySelector(".ant-drawer-open"),
      "карточка материала",
    );
    const drawer = await waitFor(
      () => document.querySelector(".ant-drawer-open"),
      "содержимое карточки",
    );
    expect(drawer.textContent).toContain("Примеры");
    expect(drawer.textContent).toContain("Исходник");

    const buildButton = await waitFor(
      () =>
        Array.from(
          document.querySelectorAll<HTMLButtonElement>(".ant-drawer button"),
        ).find((button) => button.textContent?.includes("Собрать вызов")),
      "кнопка «Собрать вызов»",
    );
    await act(async () => buildButton.click());
    await waitFor(
      () => document.querySelector('[data-testid="builder-page"]'),
      "конструктор",
    );
    await waitFor(
      () =>
        document.querySelector('[data-testid="builder-code"]')?.textContent ===
        "$ wnfh_set_time()",
      "готовый вызов в конструкторе",
    );

    copied = "";
    const copyButton = await waitFor(
      () =>
        document.querySelector<HTMLButtonElement>(
          'button[aria-label="Скопировать код"]',
        ),
      "кнопка копирования",
    );
    await act(async () => {
      copyButton.click();
      await sleep(20);
    });
    await waitFor(() => copied === "$ wnfh_set_time()", "IPC-копирование");

    await act(async () => {
      window.location.hash = "#/builder/wnfh_set_slot_data";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    const scene = await waitFor(
      () => document.querySelector<HTMLInputElement>("#param-scene"),
      "поле сцены",
    );
    await act(async () => setFieldValue(scene, "Утро \"на заре\""));
    await waitFor(
      () =>
        document.querySelector('[data-testid="builder-code"]')?.textContent ===
        '$ wnfh_set_slot_data(1, "24-07-1989", "Утро \\"на заре\\"")',
      "вызов после редактирования",
    );
    await act(async () => setFieldValue(scene, ""));
    await waitFor(
      () =>
        Array.from(
          document.querySelectorAll(".ant-form-item-explain-error"),
        ).some((element) => element.textContent?.includes("scene")),
      "ошибка обязательного поля",
    );
    await act(async () => setFieldValue(scene, "Утро"));
    await waitFor(
      () =>
        document.querySelector('[data-testid="builder-code"]')?.textContent ===
        '$ wnfh_set_slot_data(1, "24-07-1989", "Утро")',
      "исправленный вызов",
    );

    await act(async () => menuItem("Проверка").click());
    await waitFor(
      () => document.querySelector('[data-testid="audit-page"]'),
      "страница проверки",
    );
    await waitFor(
      () => document.querySelector('[data-testid="audit-issues"]'),
      "таблица замечаний",
      40_000,
    );
    const auditText = document.body.textContent ?? "";
    expect(auditText).toContain("Замечания");
    expect(auditText).toContain("Недопустимое значение времени суток");
    expect(auditText).toContain("wnfh_get_achievement");

    await act(async () => menuItem("Схемы").click());
    await waitFor(
      () => document.querySelector('[data-testid="schemes-page"]'),
      "страница схем",
    );
    const frame = await waitFor(
      () => document.querySelector<HTMLIFrameElement>('[data-testid="schemes-frame"]'),
      "iframe СхемМастера",
    );
    expect(frame.src).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/tools\/schemes\/$/);
  }, 90_000);
});
