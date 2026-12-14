import { describe, expect, it } from "vitest";
import {
  activeSession, createCreature, createEmptyDocument, createRandomTable, createTimer,
  createTracker, createTrackerFromCreature, SCHEMA_VERSION,
} from "./document";

describe("document factories", () => {
  it("creates an empty version 1 document", () => {
    expect(createEmptyDocument()).toEqual({
      schemaVersion: 1,
      library: { tables: [], creatures: [] },
      session: {
        timers: [], timerGroups: [], panelSizes: {},
        activeTableIds: [], tableResults: {}, trackers: [],
        openCreatureIds: [], activeCreatureTabId: null,
        statBlockDrawerExpanded: false,
      },
    });
    expect(SCHEMA_VERSION).toBe(1);
  });

  it("exposes the active session", () => {
    const document = createEmptyDocument();
    expect(activeSession(document)).toBe(document.session);
  });

  it("creates a valid default random table", () => {
    const table = createRandomTable({ name: "Loot" });
    expect(table.id).toBeTruthy();
    expect(table.name).toBe("Loot");
    expect(table.entries).toHaveLength(1);
    expect(table.entries[0]).toMatchObject({ text: "Result", weight: 1 });
  });

  it("derives timer remaining time from duration unless overridden", () => {
    expect(createTimer({ durationMs: 30_000 })).toMatchObject({
      durationMs: 30_000, remainingMs: 30_000, status: "idle", muted: false,
    });
    expect(createTimer({ remainingMs: 5_000 }).remainingMs).toBe(5_000);
  });

  it("derives tracker current value from max unless overridden", () => {
    expect(createTracker({ name: "Goblin", max: 12 })).toMatchObject({
      name: "Goblin", poolLabel: "HP", current: 12, max: 12, step: 1,
    });
    expect(createTracker({ max: 12, current: 4 }).current).toBe(4);
  });

  it("creates a tracker from a creature with or without max HP", () => {
    const goblin = createCreature({ id: "c1", name: "Goblin", maxHp: 9 });
    expect(createTrackerFromCreature(goblin)).toMatchObject({
      name: "Goblin", current: 9, max: 9, poolLabel: "HP", step: 1, creatureId: "c1",
    });
    const blank = createCreature({ id: "c2", name: "Mystery" });
    expect(createTrackerFromCreature(blank)).toMatchObject({
      name: "Mystery", current: 0, max: 0, creatureId: "c2",
    });
  });
});
