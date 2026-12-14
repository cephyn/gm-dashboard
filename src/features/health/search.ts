import { activeSession } from "../../dashboard/document";
import type { SearchQuery, SearchResult } from "../../dashboard/search";
import { matchesAllTokens, matchesName } from "../../dashboard/search";
import type { AppDocument } from "../../dashboard/types";

export function searchTrackers(document: AppDocument, query: SearchQuery): SearchResult[] {
  if (query.tokens.length === 0) {
    return [];
  }
  return activeSession(document).trackers
    .filter((tracker) =>
      matchesAllTokens(query.tokens, [tracker.name, tracker.poolLabel, tracker.note]),
    )
    .map((tracker) => ({
      kind: "tracker",
      id: tracker.id,
      title: tracker.name,
      subtitle: `${tracker.current} / ${tracker.max} ${tracker.poolLabel}`,
      nameMatch: matchesName(query.tokens, tracker.name),
    }));
}
