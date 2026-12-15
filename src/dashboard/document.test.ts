import { describe, expect, it } from "vitest";
import {
  activeSession, activeWorkspace, createCreature, createEmptyDocument, createEmptySession,
  createRandomTable, createTimer, createTracker, createTrackerFromCreature, createWorkspace,
  DEFAULT_WORKSPACE_NAME, SCHEMA_VERSION, UNTITLED_WORKSPACE_NAME,
} from "./document";
import type { SessionState } from "./types";

describe("document factories", () => {
  it("creates an empty version 2 document with one default workspace", () => {
    const document = createEmptyDocument();
    expect(document.schemaVersion).toBe(2);
    expect(document.library).toEqual({ tables: [], creatures: [] });
    expect(document.workspaces).toEqual([
      expect.objectContaining({
        id: document.activeWorkspaceId,
        name: DEFAULT_WORKSPACE_NAME,
        session: createEmptySession(),
      }),
    ]);
    const [workspace] = document.workspaces;
    expect(workspace.name).toBe(DEFAULT_WORKSPACE_NAME);
    expect(workspace.name).toBe("Default");
    expect(workspace.id).toBeTruthy();
    expect(document.activeWorkspaceId).toBe(workspace.id);
    expect(SCHEMA_VERSION).toBe(2);
  });

  it("creates workspaces with defaults and overrides", () => {
    const workspace = createWorkspace();
    expect(workspace.id).toBeTruthy();
    expect(workspace.name).toBe(UNTITLED_WORKSPACE_NAME);
    expect(workspace.name).toBe("Untitled workspace");
    expect(workspace.session).toEqual(createEmptySession());

    const session: SessionState = {
      ...createEmptySession(),
      timers: [createTimer({ id: "tm1" })],
    };
    const custom = createWorkspace({ id: "ws-2", name: "Combat", session });
    expect(custom).toEqual({ id: "ws-2", name: "Combat", session });
  });

  it("stores an optional workspace theme only when provided", () => {
    const plain = createWorkspace({ id: "ws-plain", name: "Plain" });
    expect("theme" in plain).toBe(false);
    const fantasy = createWorkspace({ id: "ws-fantasy", name: "Fantasy", theme: "fantasy" });
    expect(fantasy.theme).toBe("fantasy");
  });

  it("stores an optional workspace color mode only when provided", () => {
    const plain = createWorkspace({ id: "ws-plain-mode", name: "Plain" });
    expect("colorMode" in plain).toBe(false);
    const dark = createWorkspace({ id: "ws-dark-mode", name: "Dark", colorMode: "dark" });
    expect(dark.colorMode).toBe("dark");
  });

  it("resolves the active workspace and throws when it is unknown", () => {
    const document = createEmptyDocument();
    const other = createWorkspace({ id: "ws-2", name: "Combat" });
    document.workspaces.push(other);
    document.activeWorkspaceId = "ws-2";
    expect(activeWorkspace(document)).toBe(other);
    expect(activeSession(document)).toBe(other.session);

    document.activeWorkspaceId = "missing";
    expect(() => activeWorkspace(document)).toThrow(Error);
    expect(() => activeSession(document)).toThrow(Error);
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
