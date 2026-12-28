import {
  BrowserWindow,
  Menu,
  app,
  clipboard,
  dialog,
  ipcMain,
  shell,
  type IpcMainInvokeEvent,
} from "electron";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type {
  AuditReport,
  Bootstrap,
  SchemeDocument,
  SchemasterMutationPayload,
  SchemasterRelayoutPayload,
  SchemasterSchemaPayload,
  SchemasterStatusPayload,
  StatusPayload,
} from "../shared/api";
import { HUB_CHANNELS } from "../shared/bridge";
import {
  fetchJson,
  findWorkspaceRoot,
  isWorkspaceRoot,
  postJson,
  startBackend,
  workspacePaths,
  type Backend,
} from "./backend";
import {
  listScenarioTree,
  listScenarioSymbols,
  listScenarioWords,
  readScenarioFile,
  saveScenarioFile,
} from "./scenarios";
import { runSmoke, type SmokeResult } from "./smoke";

interface CliOptions {
  devServerUrl?: string;
  workspace?: string;
  smoke: boolean;
  smokeResult?: string;
}

let mainWindow: BrowserWindow | null = null;
let backendRef: Backend | null = null;
let backendStartPromise: Promise<Backend> | null = null;
let quitting = false;
let allowedOrigin: string | null = null;
let editorDirty = false;
let allowEditorClose = false;
let editorClosePromptOpen = false;
let editorSaveAllPending = false;

function parseCli(argv: string[]): CliOptions {
  const result: CliOptions = { smoke: false };
  for (const argument of argv) {
    if (argument.startsWith("--dev-server-url=")) {
      result.devServerUrl = argument.slice("--dev-server-url=".length);
    } else if (argument.startsWith("--workspace=")) {
      result.workspace = argument.slice("--workspace=".length);
    } else if (argument === "--smoke") {
      result.smoke = true;
    } else if (argument.startsWith("--smoke-result=")) {
      result.smokeResult = argument.slice("--smoke-result=".length);
    }
  }
  return result;
}

const cli = parseCli(process.argv.slice(1));

function writeSmokeResult(file: string | undefined, payload: SmokeResult): void {
  if (!file) return;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(payload, null, 2), "utf8");
}

function reportFatal(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  if (cli.smoke) {
    writeSmokeResult(cli.smokeResult, {
      ok: false,
      checks: [],
      error: message,
    });
    backendRef?.stop();
    app.exit(1);
    return;
  }
  dialog.showErrorBox("ГенШтаб не запустился", message);
  app.quit();
}

function backendHubDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, "backend", "Штаб")
    : path.join(app.getAppPath(), "backend", "Штаб");
}

function resolveWorkspace(): string {
  const requested = cli.workspace?.trim() || process.env.WNFH_WORKSPACE?.trim();
  if (requested) {
    const root = path.resolve(requested);
    if (!isWorkspaceRoot(root)) {
      throw new Error(
        `В указанной мастерской нет мода или проекта схемы: ${root}`,
      );
    }
    return root;
  }
  const found = findWorkspaceRoot([
    app.getAppPath(),
    process.cwd(),
    path.dirname(process.execPath),
    process.env.PORTABLE_EXECUTABLE_DIR,
  ]);
  if (found) return found;
  throw new Error(
    [
      "Не найдена рабочая папка мода.",
      "Запустите приложение из мастерской, где есть «Мы не отсюда/wnfh» и «Не должно попасть в релиз/СхемМастер/wnfh_scheme.project.json».",
      "Либо передайте --workspace=C:\\путь\\к\\мастерской (или переменную WNFH_WORKSPACE).",
    ].join(" "),
  );
}

function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  if (!mainWindow || event.sender.id !== mainWindow.webContents.id) return false;
  const frameUrl = event.senderFrame?.url ?? "";
  if (cli.devServerUrl && !app.isPackaged) {
    return frameUrl.startsWith(cli.devServerUrl);
  }
  return frameUrl.startsWith("file://");
}

function assertTrustedSender(event: IpcMainInvokeEvent): void {
  if (!isTrustedSender(event)) throw new Error("Доступ запрещён.");
}

function requireSchema(value: unknown): SchemeDocument {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Ожидается документ схемы.");
  }
  const schema = value as Partial<SchemeDocument>;
  if (!schema.nodes || typeof schema.nodes !== "object") {
    throw new Error("В документе схемы нет узлов.");
  }
  if (!schema.edges || typeof schema.edges !== "object") {
    throw new Error("В документе схемы нет связей.");
  }
  return schema as SchemeDocument;
}

function requireDay(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error("Ожидается номер дня.");
  }
  return value;
}

function registerIpc(
  getBackend: () => Promise<Backend>,
  modDir: string,
): void {
  ipcMain.handle(HUB_CHANNELS.bootstrap, async (event) => {
    assertTrustedSender(event);
    const backend = await getBackend();
    return fetchJson<Bootstrap>(backend.url, "api/hub/bootstrap", 60_000);
  });
  ipcMain.handle(HUB_CHANNELS.audit, async (event) => {
    assertTrustedSender(event);
    const backend = await getBackend();
    return fetchJson<AuditReport>(backend.url, "api/hub/audit", 60_000);
  });
  ipcMain.handle(HUB_CHANNELS.status, async (event) => {
    assertTrustedSender(event);
    const backend = await getBackend();
    return fetchJson<StatusPayload>(backend.url, "api/hub/status", 30_000);
  });
  ipcMain.handle(HUB_CHANNELS.schemasterSchema, async (event) => {
    assertTrustedSender(event);
    const backend = await getBackend();
    return fetchJson<SchemasterSchemaPayload>(
      backend.url,
      "api/schema",
      60_000,
    );
  });
  ipcMain.handle(HUB_CHANNELS.schemasterStatus, async (event) => {
    assertTrustedSender(event);
    const backend = await getBackend();
    return fetchJson<SchemasterStatusPayload>(
      backend.url,
      "api/status",
      30_000,
    );
  });
  ipcMain.handle(HUB_CHANNELS.schemasterGenerate, async (event, value: unknown) => {
    assertTrustedSender(event);
    const backend = await getBackend();
    return postJson<SchemasterMutationPayload>(
      backend.url,
      "api/generate",
      { schema: requireSchema(value) },
      120_000,
    );
  });
  ipcMain.handle(
    HUB_CHANNELS.schemasterRelayout,
    async (event, value: unknown, dayValue: unknown) => {
      assertTrustedSender(event);
      const backend = await getBackend();
      return postJson<SchemasterRelayoutPayload>(
        backend.url,
        "api/relayout",
        { schema: requireSchema(value), day: requireDay(dayValue) },
        60_000,
      );
    },
  );
  ipcMain.handle(HUB_CHANNELS.schemasterSave, async (event, value: unknown) => {
    assertTrustedSender(event);
    const backend = await getBackend();
    return postJson<SchemasterMutationPayload>(
      backend.url,
      "api/save",
      { schema: requireSchema(value) },
      120_000,
    );
  });
  ipcMain.handle(HUB_CHANNELS.schemasterBake, async (event, value: unknown) => {
    assertTrustedSender(event);
    const backend = await getBackend();
    return postJson<SchemasterMutationPayload>(
      backend.url,
      "api/bake",
      { schema: requireSchema(value) },
      180_000,
    );
  });
  ipcMain.handle(HUB_CHANNELS.schemasterLoadBaked, async (event) => {
    assertTrustedSender(event);
    const backend = await getBackend();
    return postJson<SchemasterMutationPayload>(
      backend.url,
      "api/load_baked",
      {},
      60_000,
    );
  });
  ipcMain.handle(HUB_CHANNELS.copyText, async (event, text: unknown) => {
    assertTrustedSender(event);
    if (typeof text !== "string") throw new Error("Ожидается строка.");
    await clipboard.writeText(text);
  });
  ipcMain.handle(HUB_CHANNELS.scenarioTree, (event) => {
    assertTrustedSender(event);
    return listScenarioTree(modDir);
  });
  ipcMain.handle(HUB_CHANNELS.scenarioRead, (event, relativePath: unknown) => {
    assertTrustedSender(event);
    if (typeof relativePath !== "string") {
      throw new Error("Ожидается путь к сценарию.");
    }
    return readScenarioFile(modDir, relativePath);
  });
  ipcMain.handle(HUB_CHANNELS.scenarioSave, (event, value: unknown) => {
    assertTrustedSender(event);
    return saveScenarioFile(modDir, value);
  });
  ipcMain.handle(HUB_CHANNELS.scenarioSymbols, (event) => {
    assertTrustedSender(event);
    return listScenarioSymbols(modDir);
  });
  ipcMain.handle(HUB_CHANNELS.scenarioWords, (event) => {
    assertTrustedSender(event);
    return listScenarioWords(modDir);
  });
  ipcMain.handle(HUB_CHANNELS.editorSetDirty, (event, dirty: unknown) => {
    assertTrustedSender(event);
    if (typeof dirty !== "boolean") {
      throw new Error("Ожидается признак несохранённых изменений.");
    }
    editorDirty = dirty;
  });
  ipcMain.handle(
    HUB_CHANNELS.editorCompleteClose,
    (event, ok: unknown) => {
      assertTrustedSender(event);
      if (typeof ok !== "boolean") {
        throw new Error("Ожидается результат сохранения.");
      }
      if (!editorSaveAllPending) return;
      editorSaveAllPending = false;
      if (ok && mainWindow && !mainWindow.isDestroyed()) {
        editorDirty = false;
        allowEditorClose = true;
        mainWindow.close();
      }
    },
  );
}

function createWindow(show: boolean): BrowserWindow {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    show: false,
    title: "ГенШтаб",
    icon: path.join(app.getAppPath(), "build", "icon.ico"),
    backgroundColor: "#0b1110",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  win.once("ready-to-show", () => {
    if (show) win.show();
  });
  win.on("close", (event) => {
    if (!editorDirty || allowEditorClose) return;
    event.preventDefault();
    if (editorClosePromptOpen || editorSaveAllPending) return;
    editorClosePromptOpen = true;
    void dialog
      .showMessageBox(win, {
        type: "warning",
        title: "Несохранённые сценарии",
        message: "В редакторе есть несохранённые изменения.",
        detail: "Сохранить их перед закрытием ГенШтаба?",
        buttons: [
          "Сохранить и закрыть",
          "Закрыть без сохранения",
          "Отмена",
        ],
        defaultId: 0,
        cancelId: 2,
        noLink: true,
      })
      .then(({ response }) => {
        editorClosePromptOpen = false;
        if (win.isDestroyed()) return;
        if (response === 0) {
          editorSaveAllPending = true;
          win.webContents.send(HUB_CHANNELS.editorSaveAllRequest);
        } else if (response === 1) {
          editorDirty = false;
          allowEditorClose = true;
          win.close();
        }
      })
      .catch(() => {
        editorClosePromptOpen = false;
      });
  });
  win.on("closed", () => {
    if (mainWindow === win) mainWindow = null;
    editorDirty = false;
    allowEditorClose = false;
    editorClosePromptOpen = false;
    editorSaveAllPending = false;
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, targetUrl) => {
    if (allowedOrigin) {
      const targetOrigin = new URL(targetUrl).origin;
      if (targetOrigin === allowedOrigin) return;
    } else if (targetUrl.startsWith("file://")) {
      return;
    }
    event.preventDefault();
  });
  win.webContents.on("before-input-event", (event, input) => {
    if (
      !app.isPackaged &&
      input.type === "keyDown" &&
      input.key === "F12"
    ) {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });
  return win;
}

async function loadWindow(win: BrowserWindow): Promise<void> {
  const devUrl = !app.isPackaged ? cli.devServerUrl : undefined;
  if (devUrl) {
    allowedOrigin = new URL(devUrl).origin;
    await win.loadURL(devUrl);
  } else {
    allowedOrigin = null;
    await win.loadFile(path.join(app.getAppPath(), "dist", "index.html"));
  }
}

async function boot(): Promise<void> {
  if (!cli.smoke) Menu.setApplicationMenu(null);

  const hubDir = backendHubDir();
  const hubApp = path.join(hubDir, "app.py");
  if (!existsSync(hubApp)) {
    throw new Error(
      `Не найден внутренний серверный модуль: ${hubApp}. Пересоберите приложение или восстановите папку «backend».`,
    );
  }
  const workspace = resolveWorkspace();
  const { modDir, projectPath } = workspacePaths(workspace);
  const logDir = path.join(app.getPath("userData"), "logs");
  mkdirSync(logDir, { recursive: true });
  const backendOptions = {
    hubApp,
    modDir,
    projectPath,
    logPath: path.join(logDir, "backend.log"),
    python: process.env.WNFH_PYTHON,
  };
  const ensureBackend = (): Promise<Backend> => {
    if (!backendStartPromise) {
      backendStartPromise = startBackend(backendOptions)
        .then((backend) => {
          if (quitting) {
            backend.stop();
            throw new Error("Запуск отменён.");
          }
          backendRef = backend;
          return backend;
        })
        .catch((error: unknown) => {
          backendStartPromise = null;
          throw error;
        });
    }
    return backendStartPromise;
  };

  registerIpc(ensureBackend, modDir);
  mainWindow = createWindow(!cli.smoke);
  // Окно и Python-бэкенд стартуют параллельно: первый запрос из renderer
  // дождётся готовности сервера, не задерживая появление интерфейса.
  void ensureBackend().catch(() => undefined);
  await loadWindow(mainWindow);

  if (cli.smoke) {
    const result = await runSmoke(mainWindow, modDir);
    writeSmokeResult(cli.smokeResult, result);
    backendRef?.stop();
    backendRef = null;
    backendStartPromise = null;
    app.exit(result.ok ? 0 : 1);
  }
}

const singleInstance = cli.smoke || app.requestSingleInstanceLock();
if (!singleInstance) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.on("window-all-closed", () => {
    app.quit();
  });
  app.on("before-quit", () => {
    quitting = true;
    backendRef?.stop();
    backendRef = null;
    backendStartPromise = null;
  });

  app
    .whenReady()
    .then(boot)
    .catch((error: unknown) => reportFatal(error));
}
