import type { SearchQuery, SearchResult } from "../../dashboard/search";
import { matchesAllTokens, matchesName } from "../../dashboard/search";
import type { AppDocument } from "../../dashboard/types";

export function searchCreatures(document: AppDocument, query: SearchQuery): SearchResult[] {
  if (query.tokens.length === 0) {
    return [];
  }
  return document.library.creatures
    .filter((creature) =>
      matchesAllTokens(query.tokens, [
        creature.name,
        creature.system,
        ...creature.tags,
        ...creature.fields.flatMap((field) => [field.label, field.value]),
        creature.notes,
      ]),
    )
    .map((creature) => ({
      kind: "creature",
      id: creature.id,
      title: creature.name,
      subtitle: creature.system && creature.system.trim() !== "" ? creature.system : "Creature",
      nameMatch: matchesName(query.tokens, creature.name),
    }));
}
