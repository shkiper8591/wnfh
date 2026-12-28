import type { SchemeStatus } from "../../shared/api";

export type SchemeTone = "success" | "warning" | "error";

export interface SchemeHealth {
  tone: SchemeTone;
  label: string;
  hint: string;
}

export function schemeHealth(status: SchemeStatus): SchemeHealth {
  if (!status.project_exists) {
    return {
      tone: "warning",
      label: "Проекта ещё нет",
      hint: "Откройте «СхемМастер»: редактор соберёт проект из текущих сценариев.",
    };
  }
  if (status.source_stale) {
    return {
      tone: "warning",
      label: "Сценарии изменились",
      hint: "В «СхемМастере» обновите проект из сценария, затем запеките его в мод.",
    };
  }
  if (!status.baked_exists) {
    return {
      tone: "warning",
      label: "Схема не запечена",
      hint: "В «СхемМастере» нажмите «Запечь в мод», чтобы обновить игровую схему.",
    };
  }
  if (status.baked_stale || !status.baked_matches_project) {
    return {
      tone: "warning",
      label: "Запечённая схема устарела",
      hint: "В «СхемМастере» запеките актуальный проект в мод.",
    };
  }
  return {
    tone: "success",
    label: "Схема актуальна",
    hint: "Проект, сценарии и запечённая схема совпадают.",
  };
}
