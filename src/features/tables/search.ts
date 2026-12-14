import type { SearchQuery, SearchResult } from "../../dashboard/search";
import { matchesAllTokens, matchesName } from "../../dashboard/search";
import type { AppDocument } from "../../dashboard/types";

export function searchTables(document: AppDocument, query: SearchQuery): SearchResult[] {
  if (query.tokens.length === 0) {
    return [];
  }
  return document.library.tables
    .filter((table) =>
      matchesAllTokens(query.tokens, [
        table.name,
        table.description,
        ...table.tags,
        ...table.entries.map((entry) => entry.text),
      ]),
    )
    .map((table) => ({
      kind: "table",
      id: table.id,
      title: table.name,
      subtitle: table.description.trim() !== "" ? table.description : `${table.entries.length} entries`,
      nameMatch: matchesName(query.tokens, table.name),
    }));
}
