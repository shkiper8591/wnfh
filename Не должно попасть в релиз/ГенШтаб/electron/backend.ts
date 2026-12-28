import { spawn, type ChildProcess } from "node:child_process";
import { closeSync, existsSync, openSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";

export interface BackendOptions {
  hubApp: string;
  modDir: string;
  projectPath: string;
  logPath: string;
  python?: string;
  port?: number;
  timeoutMs?: number;
}

export interface Backend {
  url: string;
  port: number;
  process: ChildProcess;
  stop(): void;
}

interface PythonCandidate {
  command: string;
  args: string[];
}

class CandidateError extends Error {}

const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export function workspacePaths(root: string) {
  return {
    modDir: path.join(root, "Мы не отсюда", "wnfh"),
    projectPath: path.join(
      root,
      "Не должно попасть в релиз",
      "СхемМастер",
      "wnfh_scheme.project.json",
    ),
  };
}

export function isWorkspaceRoot(candidate: string): boolean {
  const paths = workspacePaths(candidate);
  return existsSync(paths.modDir) && existsSync(paths.projectPath);
}

/** Ищет корень мастерской вверх от переданных стартовых папок. */
export function findWorkspaceRoot(seeds: Array<string | undefined>): string | null {
  const visited = new Set<string>();
  for (const seed of seeds) {
    if (!seed) continue;
    let current = path.resolve(seed);
    for (let depth = 0; depth < 16; depth += 1) {
      if (visited.has(current)) break;
      visited.add(current);
      if (isWorkspaceRoot(current)) return current;
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  return null;
}

export async function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Не удалось подобрать локальный порт."));
        return;
      }
      const { port } = address;
      server.close((error) => {
        if (error) reject(error);
        else resolve(port);
      });
    });
  });
}

export function pythonCandidates(override?: string): PythonCandidate[] {
  if (override?.trim()) {
    return [{ command: override.trim(), args: [] }];
  }
  if (process.platform === "win32") {
    return [
      { command: "py", args: ["-3"] },
      { command: "python", args: [] },
    ];
  }
  return [
    { command: "python3", args: [] },
    { command: "python", args: [] },
  ];
}

function hasExited(child: ChildProcess): boolean {
  return child.exitCode !== null || child.signalCode !== null;
}

async function waitForHealth(
  baseUrl: string,
  child: ChildProcess,
  timeoutMs: number,
): Promise<void> {
  let spawnError: Error | null = null;
  let exitCode: number | null = null;
  let exitSignal: NodeJS.Signals | null = null;

  const onError = (error: Error) => {
    spawnError = error;
  };
  const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
    exitCode = code;
    exitSignal = signal;
  };
  child.once("error", onError);
  child.once("exit", onExit);

  const deadline = Date.now() + timeoutMs;
  try {
    while (Date.now() < deadline) {
      if (spawnError) {
        throw new CandidateError(
          `не удалось запустить команду (${(spawnError as Error).message})`,
        );
      }
      if (exitCode !== null || exitSignal !== null) {
        throw new CandidateError(
          `Python завершился до запуска сервера (код ${exitCode ?? "—"}, сигнал ${exitSignal ?? "—"})`,
        );
      }
      try {
        const response = await fetch(`${baseUrl}api/hub/health`, {
          signal: AbortSignal.timeout(1500),
        });
        if (response.ok) {
          await response.body?.cancel();
          return;
        }
      } catch {
        // Сервер ещё стартует — повторим запрос.
      }
      await delay(120);
    }
    throw new Error(
      `Python-сервер не ответил за ${Math.round(timeoutMs / 1000)} с.`,
    );
  } finally {
    child.off("error", onError);
    child.off("exit", onExit);
  }
}

export async function startBackend(options: BackendOptions): Promise<Backend> {
  const port = options.port ?? (await findFreePort());
  const baseUrl = `http://127.0.0.1:${port}/`;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const candidates = pythonCandidates(options.python);
  const logFd = openSync(options.logPath, "a");
  let lastError: unknown = null;

  try {
    for (const candidate of candidates) {
      const args = [
        ...candidate.args,
        options.hubApp,
        "--no-browser",
        "--port",
        String(port),
        "--mod",
        options.modDir,
        "--project",
        options.projectPath,
      ];
      let child: ChildProcess;
      try {
        child = spawn(candidate.command, args, {
          cwd: path.dirname(options.hubApp),
          env: {
            ...process.env,
            PYTHONIOENCODING: "utf-8",
            PYTHONUTF8: "1",
            PYTHONUNBUFFERED: "1",
          },
          stdio: ["ignore", logFd, logFd],
          windowsHide: true,
        });
        // Ошибки запуска и завершения обрабатываются через waitForHealth;
        // постоянный слушатель нужен, чтобы kill() не дал unhandled error.
        child.on("error", () => undefined);
      } catch (error) {
        lastError = error;
        continue;
      }

      try {
        await waitForHealth(baseUrl, child, timeoutMs);
        return {
          url: baseUrl,
          port,
          process: child,
          stop() {
            if (!hasExited(child)) child.kill();
          },
        };
      } catch (error) {
        lastError = error;
        if (child.pid && !hasExited(child)) child.kill();
        if (!(error instanceof CandidateError)) break;
      }
    }
  } finally {
    closeSync(logFd);
  }

  const detail = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(
    [
      "Не удалось запустить Python-сервер.",
      detail,
      "Нужен Python 3.8+ (команда «py -3» или «python»).",
      "При нестандартной установке задайте путь в WNFH_PYTHON.",
      `Журнал: ${options.logPath}`,
    ].join(" "),
  );
}

export async function fetchJson<T>(
  baseUrl: string,
  relativePath: string,
  timeoutMs = 30_000,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(new URL(relativePath.replace(/^\//, ""), baseUrl), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Локальный сервер недоступен: ${reason}`);
  }
  if (!response.ok) {
    const body = (await response.text()).slice(0, 300);
    throw new Error(`Сервер ответил ${response.status}: ${body}`);
  }
  return (await response.json()) as T;
}

/** POST-запрос к локальному API «СхемМастера» с понятной ошибкой сервера. */
export async function postJson<T>(
  baseUrl: string,
  relativePath: string,
  body: unknown,
  timeoutMs = 30_000,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(new URL(relativePath.replace(/^\//, ""), baseUrl), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Локальный сервер недоступен: ${reason}`);
  }
  const raw = await response.text();
  if (!response.ok) {
    let detail = raw.slice(0, 500);
    try {
      const parsed = JSON.parse(raw) as { error?: unknown };
      if (typeof parsed.error === "string" && parsed.error.trim()) {
        detail = parsed.error;
      }
    } catch {
      // Сервер мог вернуть не JSON — покажем начало ответа.
    }
    throw new Error(detail || `Сервер ответил ${response.status}`);
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error("Сервер вернул некорректный JSON.");
  }
}
