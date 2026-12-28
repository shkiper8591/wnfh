import type { ScenarioTreeEntry } from "../../shared/api";

export interface ScenarioFileInfo {
  path: string;
  name: string;
  directory: string;
}

export function scenarioDirectory(path: string): string {
  const parts = path.split("/");
  parts.pop();
  return parts.join("/");
}

export function flattenScenarioTree(
  entries: ScenarioTreeEntry[],
  result: ScenarioFileInfo[] = [],
): ScenarioFileInfo[] {
  for (const entry of entries) {
    if (entry.type === "file") {
      result.push({
        path: entry.path,
        name: entry.name,
        directory: scenarioDirectory(entry.path),
      });
    } else if (entry.children) {
      flattenScenarioTree(entry.children, result);
    }
  }
  return result;
}

function matchScore(file: ScenarioFileInfo, query: string, terms: string[]): number {
  const name = file.name.toLowerCase();
  const fullPath = file.path.toLowerCase();
  if (name === query || name === `${query}.rpy`) return 0;
  if (name.startsWith(query)) return 1;
  if (name.includes(query)) return 2;
  if (terms.every((term) => name.includes(term))) return 3;
  if (terms.every((term) => fullPath.includes(term))) return 4;
  return Number.POSITIVE_INFINITY;
}

export function filterScenarioFiles(
  files: ScenarioFileInfo[],
  query: string,
): ScenarioFileInfo[] {
  const normalized = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return files;
  const terms = normalized.split(" ");
  return files
    .filter((file) => {
      const fullPath = file.path.toLowerCase();
      return terms.every((term) => fullPath.includes(term));
    })
    .map((file, index) => ({
      file,
      index,
      score: matchScore(file, normalized, terms),
    }))
    .sort((left, right) => left.score - right.score || left.index - right.index)
    .map(({ file }) => file);
}

export function formatScenarioSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1).replace(".", ",")} КБ`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} МБ`;
}
