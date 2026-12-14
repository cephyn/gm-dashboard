export type SearchKind = "table" | "creature" | "timer" | "tracker";

export type SearchResult = {
  kind: SearchKind;
  id: string;
  title: string;
  subtitle: string;
  nameMatch: boolean;
};

export type SearchQuery = {
  tokens: string[];
};

const KIND_ORDER: Record<SearchKind, number> = {
  table: 0,
  creature: 1,
  timer: 2,
  tracker: 3,
};

export function parseSearchQuery(raw: string): SearchQuery {
  const tokens = raw.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return { tokens };
}

export function matchesAllTokens(
  tokens: readonly string[],
  fields: readonly (string | undefined)[],
): boolean {
  if (tokens.length === 0) {
    return false;
  }
  const haystack = fields.filter((field): field is string => field !== undefined).join(" ").toLowerCase();
  return tokens.every((token) => haystack.includes(token.toLowerCase()));
}

export function matchesName(tokens: readonly string[], name: string): boolean {
  const lowerName = name.toLowerCase();
  return tokens.length > 0 && tokens.every((token) => lowerName.includes(token.toLowerCase()));
}

export function rankSearchResults(results: readonly SearchResult[]): SearchResult[] {
  return [...results].sort((a, b) => {
    if (a.nameMatch !== b.nameMatch) {
      return a.nameMatch ? -1 : 1;
    }
    const titleOrder = a.title.toLowerCase().localeCompare(b.title.toLowerCase());
    if (titleOrder !== 0) {
      return titleOrder;
    }
    return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
  });
}
