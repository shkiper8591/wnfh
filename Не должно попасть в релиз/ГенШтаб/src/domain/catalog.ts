import type { Catalog } from "../../shared/api";

export interface CharacterOption {
  value: string;
  label: string;
}

/** Персонажи в порядке сюжета; неизвестные теги — в конце по алфавиту. */
export function characterOptions(catalog: Catalog): CharacterOption[] {
  const order = new Map(
    catalog.relationship_tags.map((tag, index) => [tag, index]),
  );
  return catalog.characters
    .slice()
    .sort((left, right) => {
      const leftRank = order.get(left.tag) ?? Number.MAX_SAFE_INTEGER;
      const rightRank = order.get(right.tag) ?? Number.MAX_SAFE_INTEGER;
      if (leftRank !== rightRank) return leftRank - rightRank;
      return left.name.localeCompare(right.name, "ru");
    })
    .map((character) => ({
      value: character.tag,
      label: `${character.name} — ${character.tag}`,
    }));
}
