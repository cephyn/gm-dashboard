import { activeSession } from "../../dashboard/document";
import type { SearchQuery, SearchResult } from "../../dashboard/search";
import { matchesAllTokens, matchesName } from "../../dashboard/search";
import { formatDuration, timerRemainingMs } from "../../dashboard/timerMath";
import type { AppDocument } from "../../dashboard/types";

export function searchTimers(document: AppDocument, query: SearchQuery): SearchResult[] {
  if (query.tokens.length === 0) {
    return [];
  }
  const now = Date.now();
  return activeSession(document).timers
    .filter((timer) => timer.status !== "finished")
    .filter((timer) => matchesAllTokens(query.tokens, [timer.name]))
    .map((timer) => ({
      kind: "timer",
      id: timer.id,
      title: timer.name,
      subtitle: timer.type === "incremental"
        ? String(timer.value)
        : formatDuration(timerRemainingMs(timer, now)),
      nameMatch: matchesName(query.tokens, timer.name),
    }));
}
