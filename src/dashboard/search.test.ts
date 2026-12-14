import { afterEach, describe, expect, it, vi } from "vitest";
import { searchTrackers } from "../features/health/search";
import { searchCreatures } from "../features/creatures/search";
import { searchTables } from "../features/tables/search";
import { searchTimers } from "../features/timers/search";
import {
  activeSession,
  createCreature,
  createEmptyDocument,
  createIncrementalTimer,
  createRandomTable,
  createTimer,
  createTracker,
} from "./document";
import {
  matchesAllTokens,
  parseSearchQuery,
  rankSearchResults,
  type SearchResult,
} from "./search";
import type { AppDocument } from "./types";

function makeDocument(): AppDocument {
  const doc = createEmptyDocument();
  doc.library.tables = [
    createRandomTable({
      id: "t1",
      name: "Goblin Loot",
      description: "Cave treasures",
      tags: ["cave", "treasure"],
      entries: [
        { id: "e1", text: "Rusty dagger", weight: 1 },
        { id: "e2", text: "Gold coin", weight: 2 },
      ],
    }),
    createRandomTable({
      id: "t2",
      name: "Weather",
      description: "",
      entries: [
        { id: "e3", text: "Rain", weight: 1 },
        { id: "e4", text: "Sun", weight: 1 },
      ],
    }),
  ];
  doc.library.creatures = [
    createCreature({
      id: "c1",
      name: "Goblin",
      system: "D&D",
      tags: ["humanoid"],
      fields: [{ id: "f1", label: "AC", value: "15" }],
      notes: "Sneaky",
    }),
    createCreature({ id: "c2", name: "Wolf" }),
  ];
  activeSession(doc).timers = [
    createTimer({
      id: "tm1",
      name: "Long Rest",
      status: "running",
      durationMs: 65_000,
      remainingMs: 65_000,
      endsAt: 1_065_000,
    }),
    createTimer({ id: "tm2", name: "Goblin Ambush", status: "idle" }),
  ];
  activeSession(doc).trackers = [
    createTracker({
      id: "tr1",
      name: "Goblin",
      poolLabel: "HP",
      max: 12,
      current: 4,
      note: "Poisoned",
    }),
  ];
  return doc;
}

describe("parseSearchQuery", () => {
  it("lowercases and splits tokens", () => {
    expect(parseSearchQuery("  Goblin  Cave ").tokens).toEqual(["goblin", "cave"]);
    expect(parseSearchQuery("").tokens).toEqual([]);
    expect(parseSearchQuery("   ").tokens).toEqual([]);
  });
});

describe("matchesAllTokens", () => {
  it("requires every token in some field", () => {
    expect(
      matchesAllTokens(["goblin", "cave"], ["Goblin", undefined, "Cave dweller"]),
    ).toBe(true);
    expect(matchesAllTokens(["goblin", "cave"], ["Goblin"])).toBe(false);
    expect(matchesAllTokens([], ["Goblin"])).toBe(false);
  });
});

describe("rankSearchResults", () => {
  it("sorts by name match, title, then kind order", () => {
    const results: SearchResult[] = [
      { kind: "tracker", id: "1", title: "Alpha", subtitle: "", nameMatch: false },
      { kind: "timer", id: "2", title: "alpha", subtitle: "", nameMatch: true },
      { kind: "creature", id: "3", title: "Beta", subtitle: "", nameMatch: true },
      { kind: "table", id: "4", title: "beta", subtitle: "", nameMatch: true },
      { kind: "timer", id: "5", title: "Beta", subtitle: "", nameMatch: true },
      { kind: "creature", id: "6", title: "Beta", subtitle: "", nameMatch: true },
    ];
    const ranked = rankSearchResults(results);
    expect(ranked.map((r) => r.id)).toEqual(["2", "4", "3", "6", "5", "1"]);
  });
});

describe("search providers", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns no results for empty query tokens", () => {
    const doc = makeDocument();
    const empty = parseSearchQuery("   ");
    expect(searchTables(doc, empty)).toEqual([]);
    expect(searchCreatures(doc, empty)).toEqual([]);
    expect(searchTimers(doc, empty)).toEqual([]);
    expect(searchTrackers(doc, empty)).toEqual([]);
  });

  it("searches tables by name, description, tags, and entries", () => {
    const doc = makeDocument();
    expect(searchTables(doc, parseSearchQuery("goblin"))[0]).toMatchObject({
      kind: "table",
      id: "t1",
      title: "Goblin Loot",
      subtitle: "Cave treasures",
      nameMatch: true,
    });
    expect(searchTables(doc, parseSearchQuery("treasures")).map((r) => r.id)).toEqual(["t1"]);
    expect(searchTables(doc, parseSearchQuery("treasure")).map((r) => r.id)).toEqual(["t1"]);
    expect(searchTables(doc, parseSearchQuery("dagger")).map((r) => r.id)).toEqual(["t1"]);
    const mixed = searchTables(doc, parseSearchQuery("goblin cave"));
    expect(mixed).toHaveLength(1);
    expect(mixed[0].nameMatch).toBe(false);
    expect(searchTables(doc, parseSearchQuery("weather"))[0].subtitle).toBe("2 entries");
  });

  it("searches creatures by system, tags, fields, and notes", () => {
    const doc = makeDocument();
    expect(searchCreatures(doc, parseSearchQuery("goblin"))[0]).toMatchObject({
      kind: "creature",
      id: "c1",
      title: "Goblin",
      subtitle: "D&D",
      nameMatch: true,
    });
    expect(searchCreatures(doc, parseSearchQuery("humanoid")).map((r) => r.id)).toEqual(["c1"]);
    expect(searchCreatures(doc, parseSearchQuery("ac")).map((r) => r.id)).toEqual(["c1"]);
    expect(searchCreatures(doc, parseSearchQuery("15")).map((r) => r.id)).toEqual(["c1"]);
    expect(searchCreatures(doc, parseSearchQuery("sneaky")).map((r) => r.id)).toEqual(["c1"]);
    const wolf = searchCreatures(doc, parseSearchQuery("wolf"));
    expect(wolf[0].subtitle).toBe("Creature");
    expect(searchCreatures(doc, parseSearchQuery("d&d goblin"))[0].nameMatch).toBe(false);
  });

  it("searches creature libraries and uses the library subtitle when system is empty", () => {
    const doc = createEmptyDocument();
    doc.library.creatures = [
      createCreature({ id: "m1", name: "Goblin", library: "Monsters" }),
      createCreature({
        id: "m2",
        name: "Ogre",
        system: "Generic",
        library: "Monsters",
      }),
    ];
    const results = searchCreatures(doc, parseSearchQuery("monsters"));
    expect(results.map((result) => result.id)).toEqual(["m1", "m2"]);
    expect(results[0].subtitle).toBe("Monsters");
    expect(results[1].subtitle).toBe("Generic");
  });

  it("searches active timer names with formatted remaining time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const doc = makeDocument();
    expect(searchTimers(doc, parseSearchQuery("rest"))).toEqual([
      {
        kind: "timer",
        id: "tm1",
        title: "Long Rest",
        subtitle: "01:05",
        nameMatch: true,
      },
    ]);
    expect(searchTimers(doc, parseSearchQuery("goblin")).map((r) => r.id)).toEqual(["tm2"]);
  });

  it("excludes finished timers from timer search results", () => {
    const doc = makeDocument();
    activeSession(doc).timers.push(
      createTimer({ id: "tm3", name: "Goblin Alarm Finished", status: "finished" }),
      createTimer({ id: "tm4", name: "Goblin Alarm Paused", status: "paused" }),
      createTimer({ id: "tm5", name: "Goblin Alarm Running", status: "running" }),
    );
    const ids = searchTimers(doc, parseSearchQuery("goblin")).map((r) => r.id);
    expect(ids).toEqual(["tm2", "tm4", "tm5"]);
  });

  it("shows an incremental timer's current value in search results", () => {
    const doc = createEmptyDocument();
    activeSession(doc).timers = [{ ...createIncrementalTimer("Rounds", 3), value: 7 }];
    expect(searchTimers(doc, parseSearchQuery("rounds"))[0].subtitle).toBe("7");
  });

  it("searches active trackers by name, pool label, and note", () => {
    const doc = makeDocument();
    expect(searchTrackers(doc, parseSearchQuery("goblin"))).toEqual([
      {
        kind: "tracker",
        id: "tr1",
        title: "Goblin",
        subtitle: "4 / 12 HP",
        nameMatch: true,
      },
    ]);
    expect(searchTrackers(doc, parseSearchQuery("hp")).map((r) => r.id)).toEqual(["tr1"]);
    const poisoned = searchTrackers(doc, parseSearchQuery("poisoned"));
    expect(poisoned.map((r) => r.id)).toEqual(["tr1"]);
    expect(poisoned[0].nameMatch).toBe(false);
  });
});
