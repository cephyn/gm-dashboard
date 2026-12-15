import { describe, expect, it } from "vitest";
import {
  activeSession,
  createCreature,
  createEmptyDocument,
  createEmptySession,
  createIncrementalTimer,
  createRandomTable,
  createTimer,
  createTracker,
  createWorkspace,
} from "./document";
import { dashboardReducer } from "./reducer";
import type {
  AppDocument,
  ClockTimer,
  Creature,
  HealthTracker,
  RandomTable,
  RollResult,
  SessionState,
  Timer,
  TimerGroup,
} from "./types";

function makeTable(id: string, overrides?: Partial<RandomTable>): RandomTable {
  return createRandomTable({ id, name: `Table ${id}`, ...overrides });
}

function makeCreature(id: string, overrides?: Partial<Creature>): Creature {
  return createCreature({ id, name: `Creature ${id}`, ...overrides });
}

function makeTracker(id: string, overrides?: Partial<HealthTracker>): HealthTracker {
  return createTracker({ id, ...overrides });
}

function makeTimer(id: string, overrides?: Partial<ClockTimer>): Timer {
  return createTimer({ id, ...overrides });
}

function makeState(
  init: {
    tables?: RandomTable[];
    creatures?: Creature[];
    timers?: Timer[];
    timerGroups?: TimerGroup[];
    activeTableIds?: string[];
    tableResults?: Record<string, RollResult>;
    trackers?: HealthTracker[];
    openCreatureIds?: string[];
    activeCreatureTabId?: string | null;
    statBlockDrawerExpanded?: boolean;
  } = {},
): AppDocument {
  const state = createEmptyDocument();
  state.library = { tables: init.tables ?? [], creatures: init.creatures ?? [] };
  const session: SessionState = {
    ...activeSession(state),
    timers: init.timers ?? [],
    timerGroups: init.timerGroups ?? [],
    activeTableIds: init.activeTableIds ?? [],
    tableResults: init.tableResults ?? {},
    trackers: init.trackers ?? [],
    openCreatureIds: init.openCreatureIds ?? [],
    activeCreatureTabId: init.activeCreatureTabId ?? null,
    statBlockDrawerExpanded: init.statBlockDrawerExpanded ?? false,
  };
  state.workspaces = state.workspaces.map((workspace) =>
    workspace.id === state.activeWorkspaceId ? { ...workspace, session } : workspace,
  );
  return state;
}

const resultA: RollResult = { entryId: "e1", text: "Sword", rolledAt: 100 };
const resultB: RollResult = { entryId: "e2", text: "Shield", rolledAt: 200 };

describe("table lifecycle", () => {
  it("appends tables with ADD_TABLE", () => {
    const existing = makeTable("t1");
    const added = makeTable("t2");
    const state = makeState({ tables: [existing] });

    const next = dashboardReducer(state, { type: "ADD_TABLE", table: added });

    expect(next.library.tables).toEqual([existing, added]);
    expect(next.library.tables).not.toBe(state.library.tables);
  });

  it("replaces a table by id with UPDATE_TABLE", () => {
    const original = makeTable("t1");
    const other = makeTable("t2");
    const updated = makeTable("t1", { name: "Renamed" });
    const state = makeState({ tables: [original, other] });

    const next = dashboardReducer(state, { type: "UPDATE_TABLE", table: updated });

    expect(next.library.tables).toEqual([updated, other]);
    expect(
      dashboardReducer(state, { type: "UPDATE_TABLE", table: makeTable("missing") }),
    ).toBe(state);
  });

  it("removes a deleted table, its active id, and its result", () => {
    const state = makeState({
      tables: [makeTable("t1"), makeTable("t2")],
      activeTableIds: ["t2", "t1"],
      tableResults: { t1: resultA, t2: resultB },
    });

    const next = dashboardReducer(state, { type: "DELETE_TABLE", id: "t1" });

    expect(next.library.tables.map((table) => table.id)).toEqual(["t2"]);
    expect(activeSession(next).activeTableIds).toEqual(["t2"]);
    expect(activeSession(next).tableResults).toEqual({ t2: resultB });
    expect(activeSession(next).tableResults).not.toBe(activeSession(state).tableResults);
    expect(activeSession(state).tableResults).toEqual({ t1: resultA, t2: resultB });
    expect(dashboardReducer(state, { type: "DELETE_TABLE", id: "missing" })).toBe(state);
  });

  it("adds and removes active tables without duplicates or missing tables", () => {
    const state = makeState({
      tables: [makeTable("t1"), makeTable("t2")],
      activeTableIds: ["t1"],
    });

    expect(dashboardReducer(state, { type: "ADD_ACTIVE_TABLE", tableId: "t1" })).toBe(state);
    expect(dashboardReducer(state, { type: "ADD_ACTIVE_TABLE", tableId: "missing" })).toBe(state);

    const added = dashboardReducer(state, { type: "ADD_ACTIVE_TABLE", tableId: "t2" });
    expect(activeSession(added).activeTableIds).toEqual(["t1", "t2"]);

    const removed = dashboardReducer(state, { type: "REMOVE_ACTIVE_TABLE", tableId: "t1" });
    expect(activeSession(removed).activeTableIds).toEqual([]);
    expect(dashboardReducer(state, { type: "REMOVE_ACTIVE_TABLE", tableId: "missing" })).toBe(
      state,
    );
  });

  it("stores results only for active tables", () => {
    const state = makeState({
      tables: [makeTable("t1"), makeTable("t2")],
      activeTableIds: ["t1"],
    });

    const next = dashboardReducer(state, {
      type: "SET_TABLE_RESULT",
      tableId: "t1",
      result: resultA,
    });
    expect(activeSession(next).tableResults).toEqual({ t1: resultA });

    const latest = dashboardReducer(next, {
      type: "SET_TABLE_RESULT",
      tableId: "t1",
      result: resultB,
    });
    expect(activeSession(latest).tableResults).toEqual({ t1: resultB });

    expect(
      dashboardReducer(state, { type: "SET_TABLE_RESULT", tableId: "t2", result: resultA }),
    ).toBe(state);
  });
});

describe("creature library", () => {
  it("appends and replaces creatures", () => {
    const first = makeCreature("c1");
    const second = makeCreature("c2");
    const state = makeState({ creatures: [first] });

    const added = dashboardReducer(state, { type: "ADD_CREATURE", creature: second });
    expect(added.library.creatures).toEqual([first, second]);

    const renamed = makeCreature("c1", { name: "Renamed" });
    const updated = dashboardReducer(state, { type: "UPDATE_CREATURE", creature: renamed });
    expect(updated.library.creatures).toEqual([renamed]);
    expect(
      dashboardReducer(state, { type: "UPDATE_CREATURE", creature: makeCreature("missing") }),
    ).toBe(state);
  });
});

describe("creature tabs", () => {
  it("opens, selects, and expands tabs without duplicating them", () => {
    const state = makeState({ creatures: [makeCreature("c1"), makeCreature("c2")] });

    const opened = dashboardReducer(state, { type: "OPEN_CREATURE_TAB", creatureId: "c1" });
    expect(activeSession(opened)).toMatchObject({
      openCreatureIds: ["c1"],
      activeCreatureTabId: "c1",
      statBlockDrawerExpanded: true,
    });
    expect(
      dashboardReducer(opened, { type: "OPEN_CREATURE_TAB", creatureId: "c1" }),
    ).toBe(opened);

    const second = dashboardReducer(opened, { type: "OPEN_CREATURE_TAB", creatureId: "c2" });
    expect(activeSession(second).openCreatureIds).toEqual(["c1", "c2"]);
    expect(activeSession(second).activeCreatureTabId).toBe("c2");

    const collapsed = {
      ...second,
      workspaces: second.workspaces.map((workspace) =>
        workspace.id === second.activeWorkspaceId
          ? {
              ...workspace,
              session: { ...workspace.session, statBlockDrawerExpanded: false },
            }
          : workspace,
      ),
    };
    const reopened = dashboardReducer(collapsed, { type: "OPEN_CREATURE_TAB", creatureId: "c1" });
    expect(activeSession(reopened).openCreatureIds).toEqual(["c1", "c2"]);
    expect(activeSession(reopened).activeCreatureTabId).toBe("c1");
    expect(activeSession(reopened).statBlockDrawerExpanded).toBe(true);
  });

  it("selects an open tab and expands the drawer", () => {
    const state = makeState({
      creatures: [makeCreature("c1"), makeCreature("c2")],
      openCreatureIds: ["c1", "c2"],
      activeCreatureTabId: "c1",
      statBlockDrawerExpanded: false,
    });

    const next = dashboardReducer(state, { type: "SELECT_CREATURE_TAB", creatureId: "c2" });
    expect(activeSession(next).activeCreatureTabId).toBe("c2");
    expect(activeSession(next).statBlockDrawerExpanded).toBe(true);
    expect(
      dashboardReducer(state, { type: "SELECT_CREATURE_TAB", creatureId: "missing" }),
    ).toBe(state);
  });

  it("toggles the drawer only when tabs exist", () => {
    const expandedState = makeState({ openCreatureIds: ["c1"] });
    const expanded = dashboardReducer(expandedState, { type: "TOGGLE_CREATURE_DRAWER" });
    expect(activeSession(expanded).statBlockDrawerExpanded).toBe(true);
    const collapsed = dashboardReducer(expanded, { type: "TOGGLE_CREATURE_DRAWER" });
    expect(activeSession(collapsed).statBlockDrawerExpanded).toBe(false);

    const empty = makeState();
    expect(dashboardReducer(empty, { type: "TOGGLE_CREATURE_DRAWER" })).toBe(empty);
  });

  it("closes an active middle tab by selecting the next tab", () => {
    const state = makeState({
      creatures: [makeCreature("c1"), makeCreature("c2"), makeCreature("c3")],
      openCreatureIds: ["c1", "c2", "c3"],
      activeCreatureTabId: "c2",
      statBlockDrawerExpanded: true,
    });

    const next = dashboardReducer(state, { type: "CLOSE_CREATURE_TAB", creatureId: "c2" });
    expect(activeSession(next).openCreatureIds).toEqual(["c1", "c3"]);
    expect(activeSession(next).activeCreatureTabId).toBe("c3");
    expect(activeSession(next).statBlockDrawerExpanded).toBe(true);
  });

  it("retains the active tab when closing an inactive tab", () => {
    const state = makeState({
      openCreatureIds: ["c1", "c2"],
      activeCreatureTabId: "c1",
      statBlockDrawerExpanded: true,
    });

    const next = dashboardReducer(state, { type: "CLOSE_CREATURE_TAB", creatureId: "c2" });
    expect(activeSession(next).openCreatureIds).toEqual(["c1"]);
    expect(activeSession(next).activeCreatureTabId).toBe("c1");
    expect(activeSession(next).statBlockDrawerExpanded).toBe(true);
  });

  it("clears the active tab and collapses when closing the last tab", () => {
    const state = makeState({
      creatures: [makeCreature("c1")],
      openCreatureIds: ["c1"],
      activeCreatureTabId: "c1",
      statBlockDrawerExpanded: true,
    });

    const next = dashboardReducer(state, { type: "CLOSE_CREATURE_TAB", creatureId: "c1" });
    expect(activeSession(next).openCreatureIds).toEqual([]);
    expect(activeSession(next).activeCreatureTabId).toBeNull();
    expect(activeSession(next).statBlockDrawerExpanded).toBe(false);
    expect(dashboardReducer(state, { type: "CLOSE_CREATURE_TAB", creatureId: "missing" })).toBe(
      state,
    );
  });

  it("deletes a creature, closes its tab, and unlinks trackers without removing them", () => {
    const first = makeCreature("c1");
    const second = makeCreature("c2");
    const linkedToDeleted = makeTracker("h1", { name: "Link", creatureId: "c2" });
    const linkedToSurvivor = makeTracker("h2", { name: "Link", creatureId: "c1" });
    const plain = makeTracker("h3", { name: "Plain" });
    const state = makeState({
      creatures: [first, second],
      openCreatureIds: ["c1", "c2"],
      activeCreatureTabId: "c2",
      statBlockDrawerExpanded: true,
      trackers: [linkedToDeleted, linkedToSurvivor, plain],
    });

    const next = dashboardReducer(state, { type: "DELETE_CREATURE", id: "c2" });

    expect(next.library.creatures).toEqual([first]);
    expect(activeSession(next).openCreatureIds).toEqual(["c1"]);
    expect(activeSession(next).activeCreatureTabId).toBe("c1");
    expect(activeSession(next).statBlockDrawerExpanded).toBe(true);
    expect(activeSession(next).trackers).toHaveLength(3);
    expect(activeSession(next).trackers[0].creatureId).toBeUndefined();
    expect("creatureId" in activeSession(next).trackers[0]).toBe(true);
    expect(activeSession(next).trackers[1].creatureId).toBe("c1");
    expect(activeSession(next).trackers[2].creatureId).toBeUndefined();
    expect(dashboardReducer(state, { type: "DELETE_CREATURE", id: "missing" })).toBe(state);
  });
});

describe("trackers", () => {
  it("always appends trackers even with the same name or creature link", () => {
    const first = makeTracker("h1", { name: "Goblin", creatureId: "c1", max: 9, current: 9 });
    const second = makeTracker("h2", { name: "Goblin", creatureId: "c1", max: 9, current: 9 });
    const state = makeState({ trackers: [first] });

    const next = dashboardReducer(state, { type: "ADD_TRACKER", tracker: second });
    expect(activeSession(next).trackers).toEqual([first, second]);
    expect(activeSession(next).trackers).toHaveLength(2);
  });

  it("adjusts trackers with signed deltas and never clamps", () => {
    const tracker = makeTracker("h1", { max: 10, current: 8, step: 2 });
    const state = makeState({ trackers: [tracker] });

    const damaged = dashboardReducer(state, { type: "ADJUST_TRACKER", id: "h1", delta: -15 });
    expect(activeSession(damaged).trackers[0].current).toBe(-7);

    const healed = dashboardReducer(damaged, { type: "ADJUST_TRACKER", id: "h1", delta: 3 });
    expect(activeSession(healed).trackers[0].current).toBe(-4);

    const aboveMax = dashboardReducer(state, { type: "ADJUST_TRACKER", id: "h1", delta: 5 });
    expect(activeSession(aboveMax).trackers[0].current).toBe(13);
    expect(dashboardReducer(state, { type: "ADJUST_TRACKER", id: "missing", delta: -1 })).toBe(
      state,
    );
  });

  it("resets a tracker to its maximum", () => {
    const state = makeState({
      trackers: [makeTracker("h1", { max: 10, current: -4 })],
    });

    const next = dashboardReducer(state, { type: "RESET_TRACKER", id: "h1" });
    expect(activeSession(next).trackers[0].current).toBe(10);

    const atMax = makeState({
      trackers: [makeTracker("h1", { max: 10, current: 10 })],
    });
    expect(dashboardReducer(atMax, { type: "RESET_TRACKER", id: "h1" })).toBe(atMax);
    expect(dashboardReducer(state, { type: "RESET_TRACKER", id: "missing" })).toBe(state);
  });

  it("updates and removes trackers by id", () => {
    const first = makeTracker("h1", { name: "A" });
    const second = makeTracker("h2", { name: "B" });
    const state = makeState({ trackers: [first, second] });

    const updated = makeTracker("h1", { name: "A2", current: 3, max: 5 });
    const next = dashboardReducer(state, { type: "UPDATE_TRACKER", tracker: updated });
    expect(activeSession(next).trackers).toEqual([updated, second]);
    expect(
      dashboardReducer(state, { type: "UPDATE_TRACKER", tracker: makeTracker("missing") }),
    ).toBe(state);

    const removed = dashboardReducer(state, { type: "REMOVE_TRACKER", id: "h1" });
    expect(activeSession(removed).trackers).toEqual([second]);
    expect(dashboardReducer(state, { type: "REMOVE_TRACKER", id: "missing" })).toBe(state);
  });
});

describe("timers", () => {
  it("adds timer groups and ignores duplicate group ids", () => {
    const state = makeState();
    const group = { id: "g1", name: "Initiative" };
    const next = dashboardReducer(state, { type: "ADD_TIMER_GROUP", group });
    expect(activeSession(next).timerGroups).toEqual([group]);
    expect(dashboardReducer(next, { type: "ADD_TIMER_GROUP", group })).toBe(next);
  });

  it("adjusts every incremental timer in a group independently within bounds", () => {
    const first = { ...createIncrementalTimer("Alpha", 2, "g1"), id: "a" };
    const atZero = { ...createIncrementalTimer("Beta", 0, "g1"), id: "b" };
    const other = { ...createIncrementalTimer("Gamma", 3, "g2"), id: "c" };
    const clock = createTimer({ id: "d", name: "Delta" });
    const state = makeState({
      timers: [first, atZero, other, clock],
      timerGroups: [
        { id: "g1", name: "Initiative" },
        { id: "g2", name: "Other" },
      ],
    });

    const increased = dashboardReducer(state, {
      type: "ADJUST_TIMER_GROUP",
      groupId: "g1",
      delta: 1,
    });
    expect(activeSession(increased).timers[0]).toMatchObject({ id: "a", value: 3 });
    expect(activeSession(increased).timers[1]).toMatchObject({ id: "b", value: 1 });
    expect(activeSession(increased).timers[2]).toBe(other);
    expect(activeSession(increased).timers[3]).toBe(clock);

    const decreased = dashboardReducer(state, {
      type: "ADJUST_TIMER_GROUP",
      groupId: "g1",
      delta: -1,
    });
    expect(activeSession(decreased).timers[0]).toMatchObject({ id: "a", value: 1 });
    expect(activeSession(decreased).timers[1]).toBe(atZero);

    const allZero = makeState({
      timers: [{ ...createIncrementalTimer("Zero", 0, "g1"), id: "z" }],
      timerGroups: [{ id: "g1", name: "Initiative" }],
    });
    expect(
      dashboardReducer(allZero, { type: "ADJUST_TIMER_GROUP", groupId: "g1", delta: -1 }),
    ).toBe(allZero);
    expect(
      dashboardReducer(state, { type: "ADJUST_TIMER_GROUP", groupId: "missing", delta: 1 }),
    ).toBe(state);

    const capped = makeState({
      timers: [
        { ...createIncrementalTimer("Max", Number.MAX_SAFE_INTEGER, "g1"), id: "max" },
        { ...createIncrementalTimer("Low", 1, "g1"), id: "low" },
      ],
      timerGroups: [{ id: "g1", name: "Initiative" }],
    });
    const incremented = dashboardReducer(capped, {
      type: "ADJUST_TIMER_GROUP",
      groupId: "g1",
      delta: 1,
    });
    expect(activeSession(incremented).timers[0]).toMatchObject({
      id: "max",
      value: Number.MAX_SAFE_INTEGER,
    });
    expect(activeSession(incremented).timers[1]).toMatchObject({ id: "low", value: 2 });
  });

  it("removes a timer group when its last member is removed or moved", () => {
    const first = { ...createIncrementalTimer("Alpha", 1, "g1"), id: "a" };
    const second = { ...createIncrementalTimer("Beta", 2, "g1"), id: "b" };
    const other = { ...createIncrementalTimer("Gamma", 3, "g2"), id: "c" };
    const groups = [
      { id: "g1", name: "Initiative" },
      { id: "g2", name: "Other" },
    ];
    const state = makeState({ timers: [first, second, other], timerGroups: groups });

    const removedOne = dashboardReducer(state, { type: "REMOVE_TIMER", id: "a" });
    expect(activeSession(removedOne).timerGroups).toEqual(groups);

    const removedLast = dashboardReducer(removedOne, { type: "REMOVE_TIMER", id: "b" });
    expect(activeSession(removedLast).timerGroups).toEqual([groups[1]]);

    const moved = dashboardReducer(state, {
      type: "UPDATE_TIMER",
      timer: { ...first, groupId: "g2" },
    });
    expect(activeSession(moved).timerGroups).toEqual(groups);
    const movedLast = dashboardReducer(removedOne, {
      type: "UPDATE_TIMER",
      timer: { ...second, groupId: "g2" },
    });
    expect(activeSession(movedLast).timerGroups).toEqual([groups[1]]);
    expect(activeSession(movedLast).timers[1]).toMatchObject({ id: "c", value: 3 });

    const ungrouped = dashboardReducer(removedOne, {
      type: "UPDATE_TIMER",
      timer: { ...second, groupId: undefined },
    });
    expect(activeSession(ungrouped).timerGroups).toEqual([groups[1]]);
  });

  it("keeps incremental timers within safe integer bounds and ignores clock actions", () => {
    const timer = { ...createIncrementalTimer("Rounds", 0), id: "counter" };
    const state = makeState({ timers: [timer] });
    expect(dashboardReducer(state, {
      type: "ADJUST_INCREMENTAL_TIMER", id: "counter", delta: -1,
    })).toBe(state);
    expect(dashboardReducer(state, {
      type: "START_TIMER", id: "counter", now: 0,
    })).toBe(state);
    expect(dashboardReducer(state, {
      type: "ADJUST_TIMER", id: "counter", deltaMs: 10000, now: 0,
    })).toBe(state);
    const maxState = makeState({ timers: [{ ...timer, value: Number.MAX_SAFE_INTEGER }] });
    expect(dashboardReducer(maxState, {
      type: "ADJUST_INCREMENTAL_TIMER", id: "counter", delta: 1,
    })).toBe(maxState);
  });

  it("appends timers with ADD_TIMER", () => {
    const first = makeTimer("tm1");
    const second = makeTimer("tm2", { name: "Second" });
    const state = makeState({ timers: [first] });

    const next = dashboardReducer(state, { type: "ADD_TIMER", timer: second });
    expect(activeSession(next).timers).toEqual([first, second]);
  });

  it("starts idle and paused timers and ignores running or finished timers", () => {
    const idle = makeTimer("tm1", {
      durationMs: 60_000,
      remainingMs: 60_000,
      status: "idle",
    });
    const state = makeState({ timers: [idle] });

    const started = dashboardReducer(state, { type: "START_TIMER", id: "tm1", now: 1_000 });
    expect(activeSession(started).timers[0]).toMatchObject({
      status: "running",
      endsAt: 61_000,
      remainingMs: 60_000,
    });
    expect(
      dashboardReducer(started, { type: "START_TIMER", id: "tm1", now: 5_000 }),
    ).toBe(started);

    const paused = makeTimer("tm2", {
      durationMs: 60_000,
      remainingMs: 12_000,
      status: "paused",
    });
    const pausedState = makeState({ timers: [paused] });
    const resumed = dashboardReducer(pausedState, {
      type: "START_TIMER",
      id: "tm2",
      now: 2_000,
    });
    expect(activeSession(resumed).timers[0]).toMatchObject({
      status: "running",
      endsAt: 14_000,
      remainingMs: 12_000,
    });

    const finished = makeTimer("tm3", {
      durationMs: 60_000,
      remainingMs: 0,
      status: "finished",
    });
    const finishedState = makeState({ timers: [finished] });
    expect(
      dashboardReducer(finishedState, { type: "START_TIMER", id: "tm3", now: 1_000 }),
    ).toBe(finishedState);
    expect(dashboardReducer(state, { type: "START_TIMER", id: "missing", now: 1_000 })).toBe(
      state,
    );
  });

  it("pauses running timers at the supplied time or finishes them at zero", () => {
    const running = makeTimer("tm1", {
      durationMs: 60_000,
      remainingMs: 60_000,
      status: "running",
      endsAt: 10_000,
    });
    const state = makeState({ timers: [running] });

    const paused = dashboardReducer(state, { type: "PAUSE_TIMER", id: "tm1", now: 4_000 });
    expect(activeSession(paused).timers[0]).toMatchObject({
      status: "paused",
      remainingMs: 6_000,
      endsAt: undefined,
    });

    const finished = dashboardReducer(state, { type: "PAUSE_TIMER", id: "tm1", now: 10_000 });
    expect(activeSession(finished).timers[0]).toMatchObject({
      status: "finished",
      remainingMs: 0,
      endsAt: undefined,
    });
    expect(activeSession(finished).timers[0].endsAt).toBeUndefined();

    const idle = makeTimer("tm2", {
      durationMs: 60_000,
      remainingMs: 60_000,
      status: "idle",
    });
    const idleState = makeState({ timers: [idle] });
    expect(dashboardReducer(idleState, { type: "PAUSE_TIMER", id: "tm2", now: 5_000 })).toBe(
      idleState,
    );
    expect(dashboardReducer(state, { type: "PAUSE_TIMER", id: "missing", now: 5_000 })).toBe(
      state,
    );
  });

  it("resets a timer to idle with its full duration", () => {
    const running = makeTimer("tm1", {
      durationMs: 60_000,
      remainingMs: 30_000,
      status: "running",
      endsAt: 100_000,
    });
    const state = makeState({ timers: [running] });

    const reset = dashboardReducer(state, { type: "RESET_TIMER", id: "tm1" });
    expect(activeSession(reset).timers[0]).toMatchObject({
      status: "idle",
      durationMs: 60_000,
      remainingMs: 60_000,
      endsAt: undefined,
      muted: false,
    });

    const alreadyReset = makeState({
      timers: [
        makeTimer("tm2", { durationMs: 60_000, remainingMs: 60_000, status: "idle" }),
      ],
    });
    expect(dashboardReducer(alreadyReset, { type: "RESET_TIMER", id: "tm2" })).toBe(alreadyReset);
    expect(dashboardReducer(state, { type: "RESET_TIMER", id: "missing" })).toBe(state);
  });

  it("adjusts idle, paused, and running timers within bounds and ignores finished ones", () => {
    const paused = makeTimer("tm1", {
      durationMs: 60_000,
      remainingMs: 30_000,
      status: "paused",
    });
    const state = makeState({ timers: [paused] });

    const added = dashboardReducer(state, {
      type: "ADJUST_TIMER", id: "tm1", deltaMs: 20_000, now: 0,
    });
    expect(activeSession(added).timers[0]).toMatchObject({ remainingMs: 50_000, status: "paused" });

    const maxed = dashboardReducer(state, {
      type: "ADJUST_TIMER", id: "tm1", deltaMs: 90_000, now: 0,
    });
    expect(activeSession(maxed).timers[0]).toMatchObject({ remainingMs: 60_000, status: "paused" });

    const finished = dashboardReducer(state, {
      type: "ADJUST_TIMER", id: "tm1", deltaMs: -60_000, now: 0,
    });
    expect(activeSession(finished).timers[0]).toMatchObject({
      remainingMs: 0,
      status: "finished",
      endsAt: undefined,
    });

    const idle = makeTimer("tm2", {
      durationMs: 60_000,
      remainingMs: 60_000,
      status: "idle",
    });
    const idleState = makeState({ timers: [idle] });
    const idleAdjusted = dashboardReducer(idleState, {
      type: "ADJUST_TIMER",
      id: "tm2",
      deltaMs: -10_000,
      now: 0,
    });
    expect(activeSession(idleAdjusted).timers[0]).toMatchObject({ remainingMs: 50_000, status: "idle" });

    const running = makeTimer("tm3", {
      durationMs: 60_000,
      remainingMs: 30_000,
      status: "running",
      endsAt: 50_000,
    });
    const runningState = makeState({ timers: [running] });
    const runningAdjusted = dashboardReducer(runningState, {
      type: "ADJUST_TIMER",
      id: "tm3",
      deltaMs: 10_000,
      now: 40_000,
    });
    expect(activeSession(runningAdjusted).timers[0]).toMatchObject({
      status: "running",
      remainingMs: 20_000,
      endsAt: 60_000,
    });
    const runningCapped = dashboardReducer(runningState, {
      type: "ADJUST_TIMER",
      id: "tm3",
      deltaMs: 90_000,
      now: 40_000,
    });
    expect(activeSession(runningCapped).timers[0]).toMatchObject({
      status: "running",
      remainingMs: 60_000,
      endsAt: 100_000,
    });
    const runningFinished = dashboardReducer(runningState, {
      type: "ADJUST_TIMER",
      id: "tm3",
      deltaMs: -10_000,
      now: 40_000,
    });
    expect(activeSession(runningFinished).timers[0]).toMatchObject({
      status: "finished",
      remainingMs: 0,
      endsAt: undefined,
    });

    const finishedTimer = makeTimer("tm4", {
      durationMs: 60_000,
      remainingMs: 0,
      status: "finished",
    });
    const finishedState = makeState({ timers: [finishedTimer] });
    expect(
      dashboardReducer(finishedState, {
        type: "ADJUST_TIMER", id: "tm4", deltaMs: 10_000, now: 0,
      }),
    ).toBe(finishedState);

    expect(
      dashboardReducer(state, { type: "ADJUST_TIMER", id: "missing", deltaMs: -1, now: 0 }),
    ).toBe(state);
    expect(
      dashboardReducer(state, { type: "ADJUST_TIMER", id: "tm1", deltaMs: 0, now: 0 }),
    ).toBe(state);
  });

  it("ticks only timers that have ended and preserves state when nothing ends", () => {
    const running = makeTimer("tm1", {
      durationMs: 60_000,
      remainingMs: 30_000,
      status: "running",
      endsAt: 10_000,
    });
    const paused = makeTimer("tm2", {
      durationMs: 60_000,
      remainingMs: 20_000,
      status: "paused",
    });
    const state = makeState({ timers: [running, paused] });

    expect(dashboardReducer(state, { type: "TICK_TIMERS", now: 9_999 })).toBe(state);

    const ticked = dashboardReducer(state, { type: "TICK_TIMERS", now: 10_000 });
    expect(ticked).not.toBe(state);
    expect(activeSession(ticked).timers[0]).toMatchObject({
      status: "finished",
      remainingMs: 0,
    });
    expect(activeSession(ticked).timers[0].endsAt).toBeUndefined();
    expect(activeSession(ticked).timers[1]).toBe(paused);
  });

  it("preserves timing state on same-duration edits and resets on duration changes", () => {
    const existing = makeTimer("tm1", {
      name: "Old",
      durationMs: 60_000,
      remainingMs: 25_000,
      status: "running",
      endsAt: 100_000,
      muted: false,
    });
    const state = makeState({ timers: [existing] });

    const edited = makeTimer("tm1", {
      name: "New",
      durationMs: 60_000,
      remainingMs: 60_000,
      status: "idle",
      muted: true,
    });
    const preserved = dashboardReducer(state, { type: "UPDATE_TIMER", timer: edited });
    expect(activeSession(preserved).timers[0]).toMatchObject({
      name: "New",
      durationMs: 60_000,
      remainingMs: 25_000,
      status: "running",
      endsAt: 100_000,
      muted: true,
    });

    const resized = makeTimer("tm1", {
      name: "New",
      durationMs: 30_000,
      remainingMs: 5_000,
      status: "running",
      endsAt: 200_000,
      muted: true,
    });
    const reset = dashboardReducer(state, { type: "UPDATE_TIMER", timer: resized });
    expect(activeSession(reset).timers[0]).toMatchObject({
      name: "New",
      durationMs: 30_000,
      remainingMs: 30_000,
      status: "idle",
      endsAt: undefined,
      muted: true,
    });
    expect(activeSession(reset).timers[0].endsAt).toBeUndefined();

    const sameFields = makeTimer("tm1", {
      name: "Old",
      durationMs: 60_000,
      remainingMs: 60_000,
      status: "idle",
      muted: false,
    });
    expect(dashboardReducer(state, { type: "UPDATE_TIMER", timer: sameFields })).toBe(state);
    expect(
      dashboardReducer(state, { type: "UPDATE_TIMER", timer: makeTimer("missing") }),
    ).toBe(state);
  });

  it("toggles muted and removes timers", () => {
    const first = makeTimer("tm1", { muted: false });
    const second = makeTimer("tm2");
    const state = makeState({ timers: [first, second] });

    const muted = dashboardReducer(state, { type: "TOGGLE_TIMER_MUTED", id: "tm1" });
    expect(activeSession(muted).timers[0].muted).toBe(true);
    const unmuted = dashboardReducer(muted, { type: "TOGGLE_TIMER_MUTED", id: "tm1" });
    expect(activeSession(unmuted).timers[0].muted).toBe(false);
    expect(dashboardReducer(state, { type: "TOGGLE_TIMER_MUTED", id: "missing" })).toBe(state);

    const removed = dashboardReducer(state, { type: "REMOVE_TIMER", id: "tm1" });
    expect(activeSession(removed).timers).toEqual([second]);
    expect(dashboardReducer(state, { type: "REMOVE_TIMER", id: "missing" })).toBe(state);
  });
});

describe("panel layout", () => {
  it("stores rounded panel sizes and ignores unchanged or invalid sizes", () => {
    const state = makeState();
    const resized = dashboardReducer(state, {
      type: "SET_PANEL_SIZE",
      panel: "sidebarWidth",
      size: 312.4,
    });
    expect(activeSession(resized).panelSizes).toEqual({ sidebarWidth: 312 });
    expect(
      dashboardReducer(resized, {
        type: "SET_PANEL_SIZE",
        panel: "sidebarWidth",
        size: 312,
      }),
    ).toBe(resized);
    expect(
      dashboardReducer(resized, {
        type: "SET_PANEL_SIZE",
        panel: "topHeight",
        size: 0,
      }),
    ).toBe(resized);
    expect(
      dashboardReducer(resized, {
        type: "SET_PANEL_SIZE",
        panel: "topHeight",
        size: Number.NaN,
      }),
    ).toBe(resized);

    const next = dashboardReducer(resized, {
      type: "SET_PANEL_SIZE",
      panel: "topHeight",
      size: 180,
    });
    expect(activeSession(next).panelSizes).toEqual({ sidebarWidth: 312, topHeight: 180 });
  });
});

describe("HYDRATE", () => {
  it("returns the supplied document", () => {
    const supplied = makeState({ tables: [makeTable("t1")] });
    expect(dashboardReducer(makeState(), { type: "HYDRATE", document: supplied })).toBe(supplied);
  });
});

describe("workspaces", () => {
  it("creates a blank workspace and switches to it without touching the library", () => {
    const state = makeState({
      tables: [makeTable("t1")],
      creatures: [makeCreature("c1")],
    });
    const next = dashboardReducer(state, {
      type: "CREATE_WORKSPACE",
      id: "ws-2",
      name: "  Combat  ",
    });

    expect(next.workspaces.map((workspace) => workspace.id)).toEqual([
      state.activeWorkspaceId,
      "ws-2",
    ]);
    expect(next.workspaces[1]).toEqual({
      id: "ws-2",
      name: "Combat",
      session: createEmptySession(),
    });
    expect(next.activeWorkspaceId).toBe("ws-2");
    expect(next.library).toBe(state.library);
  });

  it("saves the current session as a deep-copied named workspace and switches to it", () => {
    const state = makeState({
      tables: [makeTable("t1")],
      creatures: [makeCreature("c1")],
      activeTableIds: ["t1"],
      tableResults: { t1: resultA },
      trackers: [makeTracker("h1", { current: 4, max: 10, creatureId: "c1" })],
      timers: [
        makeTimer("tm1", { status: "running", remainingMs: 30_000, endsAt: 90_000 }),
      ],
    });
    const withPanelSize = dashboardReducer(state, {
      type: "SET_PANEL_SIZE",
      panel: "sidebarWidth",
      size: 300,
    });
    const sourceId = withPanelSize.activeWorkspaceId;

    const next = dashboardReducer(withPanelSize, {
      type: "SAVE_WORKSPACE_AS",
      id: "ws-2",
      name: "  Combat  ",
    });

    expect(next.activeWorkspaceId).toBe("ws-2");
    const source = activeSession(withPanelSize);
    const saved = activeSession(next);
    expect(saved).toEqual(source);
    expect(saved).not.toBe(source);
    expect(saved.trackers[0]).not.toBe(source.trackers[0]);
    expect(saved.timers[0]).not.toBe(source.timers[0]);
    expect(saved.tableResults).not.toBe(source.tableResults);
    expect(saved.panelSizes).not.toBe(source.panelSizes);
    expect(saved.trackers[0].current).toBe(4);
    expect(saved.timers[0]).toMatchObject({ status: "running", remainingMs: 30_000 });
    expect(saved.tableResults).toEqual({ t1: resultA });
    expect(saved.panelSizes).toEqual({ sidebarWidth: 300 });

    const adjusted = dashboardReducer(next, {
      type: "ADJUST_TRACKER",
      id: "h1",
      delta: -1,
    });
    const sourceAfter = adjusted.workspaces.find((workspace) => workspace.id === sourceId)!;
    expect(sourceAfter.session.trackers[0].current).toBe(4);
    expect(activeSession(adjusted).trackers[0].current).toBe(3);

    const sameName = dashboardReducer(next, {
      type: "SAVE_WORKSPACE_AS",
      id: "ws-3",
      name: "Combat",
    });
    expect(sameName.workspaces).toHaveLength(3);
    expect(sameName.activeWorkspaceId).toBe("ws-3");
  });

  it("rejects blank workspace names and duplicate workspace ids", () => {
    const state = makeState();
    const existingId = state.activeWorkspaceId;

    expect(
      dashboardReducer(state, { type: "CREATE_WORKSPACE", id: "ws-2", name: "   " }),
    ).toBe(state);
    expect(
      dashboardReducer(state, { type: "CREATE_WORKSPACE", id: existingId, name: "Dup" }),
    ).toBe(state);
    expect(
      dashboardReducer(state, { type: "SAVE_WORKSPACE_AS", id: "ws-2", name: "   " }),
    ).toBe(state);
    expect(
      dashboardReducer(state, { type: "SAVE_WORKSPACE_AS", id: existingId, name: "Dup" }),
    ).toBe(state);
    expect(
      dashboardReducer(state, { type: "CREATE_WORKSPACE", id: "   ", name: "Blank id" }),
    ).toBe(state);
    expect(
      dashboardReducer(state, { type: "SAVE_WORKSPACE_AS", id: "", name: "Blank id" }),
    ).toBe(state);
  });

  it("switches active workspace and keeps session edits isolated", () => {
    const state = makeState({
      trackers: [makeTracker("h1", { name: "Source" })],
    });
    const sourceId = state.activeWorkspaceId;
    const created = dashboardReducer(state, {
      type: "CREATE_WORKSPACE",
      id: "ws-2",
      name: "Combat",
    });

    expect(dashboardReducer(created, { type: "SWITCH_WORKSPACE", id: "missing" })).toBe(created);
    expect(dashboardReducer(created, { type: "SWITCH_WORKSPACE", id: "ws-2" })).toBe(created);

    const onSecond = dashboardReducer(created, {
      type: "ADD_TRACKER",
      tracker: makeTracker("h2", { name: "Added" }),
    });
    expect(activeSession(onSecond).trackers.map((tracker) => tracker.id)).toEqual(["h2"]);
    expect(
      onSecond.workspaces.find((workspace) => workspace.id === sourceId)!.session.trackers.map(
        (tracker) => tracker.id,
      ),
    ).toEqual(["h1"]);

    const switched = dashboardReducer(onSecond, { type: "SWITCH_WORKSPACE", id: sourceId });
    expect(switched.activeWorkspaceId).toBe(sourceId);
    const editedSource = dashboardReducer(switched, {
      type: "ADD_TRACKER",
      tracker: makeTracker("h3", { name: "Source edit" }),
    });
    expect(activeSession(editedSource).trackers.map((tracker) => tracker.id)).toEqual([
      "h1",
      "h3",
    ]);
    expect(
      editedSource.workspaces
        .find((workspace) => workspace.id === "ws-2")!
        .session.trackers.map((tracker) => tracker.id),
    ).toEqual(["h2"]);
  });

  it("renames a workspace and ignores blank or unchanged names", () => {
    const state = makeState();
    const id = state.activeWorkspaceId;

    const renamed = dashboardReducer(state, {
      type: "RENAME_WORKSPACE",
      id,
      name: "  Combat  ",
    });
    expect(renamed.workspaces[0].name).toBe("Combat");
    expect(renamed.workspaces[0].session).toBe(state.workspaces[0].session);

    expect(
      dashboardReducer(renamed, { type: "RENAME_WORKSPACE", id, name: "   " }),
    ).toBe(renamed);
    expect(
      dashboardReducer(renamed, { type: "RENAME_WORKSPACE", id, name: "Combat" }),
    ).toBe(renamed);
    expect(
      dashboardReducer(renamed, { type: "RENAME_WORKSPACE", id, name: "  Combat  " }),
    ).toBe(renamed);
    expect(
      dashboardReducer(renamed, { type: "RENAME_WORKSPACE", id: "missing", name: "Other" }),
    ).toBe(renamed);
  });

  it("deletes a workspace by selecting the next or previous workspace and blocks deleting the last one", () => {
    const base = makeState();
    const firstId = base.activeWorkspaceId;
    const seeded: AppDocument = {
      ...base,
      workspaces: [
        ...base.workspaces,
        createWorkspace({ id: "ws-2", name: "Second" }),
        createWorkspace({ id: "ws-3", name: "Third" }),
      ],
      activeWorkspaceId: "ws-2",
    };

    const deletedMiddle = dashboardReducer(seeded, {
      type: "DELETE_WORKSPACE",
      id: "ws-2",
    });
    expect(deletedMiddle.workspaces.map((workspace) => workspace.id)).toEqual([
      firstId,
      "ws-3",
    ]);
    expect(deletedMiddle.activeWorkspaceId).toBe("ws-3");

    const activeFirst = dashboardReducer(seeded, {
      type: "SWITCH_WORKSPACE",
      id: firstId,
    });
    const deletedFirst = dashboardReducer(activeFirst, {
      type: "DELETE_WORKSPACE",
      id: firstId,
    });
    expect(deletedFirst.workspaces.map((workspace) => workspace.id)).toEqual(["ws-2", "ws-3"]);
    expect(deletedFirst.activeWorkspaceId).toBe("ws-2");

    const deletedInactive = dashboardReducer(seeded, {
      type: "DELETE_WORKSPACE",
      id: "ws-3",
    });
    expect(deletedInactive.activeWorkspaceId).toBe("ws-2");
    expect(deletedInactive.workspaces.map((workspace) => workspace.id)).toEqual([
      firstId,
      "ws-2",
    ]);

    const single = dashboardReducer(seeded, { type: "DELETE_WORKSPACE", id: "ws-3" });
    const oneMore = dashboardReducer(single, { type: "DELETE_WORKSPACE", id: "ws-2" });
    expect(oneMore.workspaces).toHaveLength(1);
    expect(oneMore.activeWorkspaceId).toBe(firstId);
    expect(dashboardReducer(oneMore, { type: "DELETE_WORKSPACE", id: firstId })).toBe(oneMore);
    expect(dashboardReducer(seeded, { type: "DELETE_WORKSPACE", id: "missing" })).toBe(seeded);
  });

  it("deletes a table from every workspace", () => {
    const state = makeState({
      tables: [makeTable("t1"), makeTable("t2")],
    });
    const originalId = state.activeWorkspaceId;
    let doc = dashboardReducer(state, { type: "ADD_ACTIVE_TABLE", tableId: "t1" });
    doc = dashboardReducer(doc, { type: "ADD_ACTIVE_TABLE", tableId: "t2" });
    doc = dashboardReducer(doc, {
      type: "SET_TABLE_RESULT",
      tableId: "t1",
      result: resultA,
    });
    doc = dashboardReducer(doc, {
      type: "SET_TABLE_RESULT",
      tableId: "t2",
      result: resultB,
    });
    doc = dashboardReducer(doc, { type: "CREATE_WORKSPACE", id: "ws-2", name: "Combat" });
    doc = dashboardReducer(doc, { type: "ADD_ACTIVE_TABLE", tableId: "t1" });
    doc = dashboardReducer(doc, {
      type: "SET_TABLE_RESULT",
      tableId: "t1",
      result: resultB,
    });

    const next = dashboardReducer(doc, { type: "DELETE_TABLE", id: "t1" });

    expect(next.library.tables.map((table) => table.id)).toEqual(["t2"]);
    for (const workspace of next.workspaces) {
      expect(workspace.session.activeTableIds).not.toContain("t1");
      expect(workspace.session.tableResults.t1).toBeUndefined();
    }
    const original = next.workspaces.find((workspace) => workspace.id === originalId)!;
    expect(original.session.activeTableIds).toEqual(["t2"]);
    expect(original.session.tableResults).toEqual({ t2: resultB });
    const combat = next.workspaces.find((workspace) => workspace.id === "ws-2")!;
    expect(combat.session.activeTableIds).toEqual([]);
    expect(combat.session.tableResults).toEqual({});
    expect(dashboardReducer(next, { type: "DELETE_TABLE", id: "missing" })).toBe(next);
  });

  it("deletes a creature from every workspace, closing tabs and clearing tracker links", () => {
    const state = makeState({
      creatures: [makeCreature("c1"), makeCreature("c2")],
      openCreatureIds: ["c1", "c2"],
      activeCreatureTabId: "c2",
      statBlockDrawerExpanded: true,
      trackers: [
        makeTracker("h1", { creatureId: "c2" }),
        makeTracker("h2", { creatureId: "c1" }),
      ],
    });
    const originalId = state.activeWorkspaceId;
    let doc = dashboardReducer(state, {
      type: "CREATE_WORKSPACE",
      id: "ws-2",
      name: "Combat",
    });
    doc = dashboardReducer(doc, { type: "OPEN_CREATURE_TAB", creatureId: "c2" });
    doc = dashboardReducer(doc, {
      type: "ADD_TRACKER",
      tracker: makeTracker("h3", { creatureId: "c2" }),
    });

    const next = dashboardReducer(doc, { type: "DELETE_CREATURE", id: "c2" });

    expect(next.library.creatures.map((creature) => creature.id)).toEqual(["c1"]);
    const original = next.workspaces.find((workspace) => workspace.id === originalId)!;
    expect(original.session.openCreatureIds).toEqual(["c1"]);
    expect(original.session.activeCreatureTabId).toBe("c1");
    expect(original.session.statBlockDrawerExpanded).toBe(true);
    expect(original.session.trackers[0].creatureId).toBeUndefined();
    expect(original.session.trackers[1].creatureId).toBe("c1");
    const combat = next.workspaces.find((workspace) => workspace.id === "ws-2")!;
    expect(combat.session.openCreatureIds).toEqual([]);
    expect(combat.session.activeCreatureTabId).toBeNull();
    expect(combat.session.statBlockDrawerExpanded).toBe(false);
    expect(combat.session.trackers[0].creatureId).toBeUndefined();
    expect(dashboardReducer(next, { type: "DELETE_CREATURE", id: "missing" })).toBe(next);
  });

  it("sets one workspace theme and ignores no-op or invalid updates", () => {
    const state = makeState();
    const firstId = state.activeWorkspaceId;
    const second = createWorkspace({ id: "ws-2", name: "Combat", theme: "sci-fi" });
    const seeded: AppDocument = {
      ...state,
      workspaces: [...state.workspaces, second],
      activeWorkspaceId: second.id,
    };

    expect(
      dashboardReducer(seeded, {
        type: "SET_WORKSPACE_THEME",
        id: firstId,
        theme: "default",
      }),
    ).toBe(seeded);

    const themed = dashboardReducer(seeded, {
      type: "SET_WORKSPACE_THEME",
      id: firstId,
      theme: "fantasy",
    });
    expect(themed.workspaces.find((workspace) => workspace.id === firstId)?.theme).toBe(
      "fantasy",
    );
    expect(themed.workspaces.find((workspace) => workspace.id === "ws-2")?.theme).toBe(
      "sci-fi",
    );
    expect(themed.activeWorkspaceId).toBe(second.id);

    expect(
      dashboardReducer(themed, {
        type: "SET_WORKSPACE_THEME",
        id: firstId,
        theme: "fantasy",
      }),
    ).toBe(themed);
    expect(
      dashboardReducer(themed, {
        type: "SET_WORKSPACE_THEME",
        id: "missing",
        theme: "modern",
      }),
    ).toBe(themed);
    expect(
      dashboardReducer(themed, {
        type: "SET_WORKSPACE_THEME",
        id: firstId,
        theme: "horror" as never,
      }),
    ).toBe(themed);
  });

  it("copies the theme on Save as and starts New blank with Default", () => {
    const state = makeState();
    const sourceId = state.activeWorkspaceId;
    const themed = dashboardReducer(state, {
      type: "SET_WORKSPACE_THEME",
      id: sourceId,
      theme: "modern",
    });

    const saved = dashboardReducer(themed, {
      type: "SAVE_WORKSPACE_AS",
      id: "ws-2",
      name: "Modern prep",
    });
    expect(saved.workspaces.find((workspace) => workspace.id === "ws-2")?.theme).toBe(
      "modern",
    );

    const blank = dashboardReducer(saved, {
      type: "CREATE_WORKSPACE",
      id: "ws-3",
      name: "Blank",
    });
    expect(blank.workspaces.find((workspace) => workspace.id === "ws-3")?.theme).toBeUndefined();
  });

  it("sets one workspace color mode and ignores no-op or invalid updates", () => {
    const state = makeState();
    const firstId = state.activeWorkspaceId;
    const second = createWorkspace({ id: "ws-2", name: "Night", colorMode: "dark" });
    const seeded: AppDocument = {
      ...state,
      workspaces: [...state.workspaces, second],
      activeWorkspaceId: second.id,
    };

    const updated = dashboardReducer(seeded, {
      type: "SET_WORKSPACE_COLOR_MODE",
      id: firstId,
      mode: "light",
    });
    expect(updated.workspaces.find((workspace) => workspace.id === firstId)?.colorMode).toBe(
      "light",
    );
    expect(updated.workspaces.find((workspace) => workspace.id === "ws-2")?.colorMode).toBe(
      "dark",
    );
    expect(updated.activeWorkspaceId).toBe(second.id);

    expect(
      dashboardReducer(updated, {
        type: "SET_WORKSPACE_COLOR_MODE",
        id: firstId,
        mode: "light",
      }),
    ).toBe(updated);
    expect(
      dashboardReducer(updated, {
        type: "SET_WORKSPACE_COLOR_MODE",
        id: "missing",
        mode: "dark",
      }),
    ).toBe(updated);
    expect(
      dashboardReducer(updated, {
        type: "SET_WORKSPACE_COLOR_MODE",
        id: firstId,
        mode: "sepia" as never,
      }),
    ).toBe(updated);
  });

  it("copies the color mode on Save as and starts New blank without one", () => {
    const state = makeState();
    const sourceId = state.activeWorkspaceId;
    const dark = dashboardReducer(state, {
      type: "SET_WORKSPACE_COLOR_MODE",
      id: sourceId,
      mode: "dark",
    });

    const saved = dashboardReducer(dark, {
      type: "SAVE_WORKSPACE_AS",
      id: "ws-2",
      name: "Night prep",
    });
    expect(saved.workspaces.find((workspace) => workspace.id === "ws-2")?.colorMode).toBe(
      "dark",
    );

    const blank = dashboardReducer(saved, {
      type: "CREATE_WORKSPACE",
      id: "ws-3",
      name: "Blank",
    });
    expect(
      blank.workspaces.find((workspace) => workspace.id === "ws-3")?.colorMode,
    ).toBeUndefined();
  });
});

describe("import actions", () => {
  function withSecondWorkspace(
    state: AppDocument,
    patch: (session: SessionState) => void,
  ): AppDocument {
    const workspace = createWorkspace({ id: "ws-2", name: "Second" });
    patch(workspace.session);
    return { ...state, workspaces: [...state.workspaces, workspace] };
  }

  it("imports tables with create, append, and replace modes across workspaces", () => {
    const loot = makeTable("t1", {
      name: "Loot",
      description: "Treasure",
      tags: ["loot"],
      entries: [{ id: "old", text: "Gold", weight: 1 }],
    });
    const state = withSecondWorkspace(
      makeState({
        tables: [loot],
        activeTableIds: ["t1"],
        tableResults: { t1: resultA },
      }),
      (session) => {
        session.activeTableIds = ["t1"];
        session.tableResults = { t1: resultB };
      },
    );
    const created = makeTable("t2", {
      name: "Weather",
      entries: [{ id: "w1", text: "Rain", weight: 1 }],
    });

    const appended = dashboardReducer(state, {
      type: "IMPORT_TABLES",
      imports: [
        { mode: "create", table: created },
        {
          mode: "append",
          tableId: "t1",
          entries: [{ id: "new", text: "Gem", weight: 2 }],
        },
      ],
    });

    expect(appended.library.tables.map((table) => table.id)).toEqual(["t1", "t2"]);
    expect(appended.library.tables[0]).toMatchObject({
      name: "Loot",
      description: "Treasure",
      tags: ["loot"],
    });
    expect(appended.library.tables[0].entries.map((entry) => entry.id)).toEqual([
      "old",
      "new",
    ]);
    expect(appended.workspaces[0].session.activeTableIds).toEqual(["t1"]);
    expect(appended.workspaces[0].session.tableResults).toEqual({ t1: resultA });
    expect(appended.workspaces[1].session.tableResults).toEqual({ t1: resultB });

    const replaced = dashboardReducer(state, {
      type: "IMPORT_TABLES",
      imports: [
        {
          mode: "replace",
          tableId: "t1",
          entries: [{ id: "r1", text: "Ruby", weight: 1 }],
        },
      ],
    });

    expect(replaced.library.tables).toHaveLength(1);
    expect(replaced.library.tables[0]).toMatchObject({
      id: "t1",
      name: "Loot",
      description: "Treasure",
      tags: ["loot"],
    });
    expect(replaced.library.tables[0].entries.map((entry) => entry.id)).toEqual(["r1"]);
    for (const workspace of replaced.workspaces) {
      expect(workspace.session.activeTableIds).toEqual(["t1"]);
      expect(workspace.session.tableResults).toEqual({});
    }

    expect(
      dashboardReducer(state, { type: "IMPORT_TABLES", imports: [] }),
    ).toBe(state);
    expect(
      dashboardReducer(state, {
        type: "IMPORT_TABLES",
        imports: [{ mode: "replace", tableId: "missing", entries: [] }],
      }),
    ).toBe(state);
  });

  it("replaces one creature library and cleans every workspace without touching others", () => {
    const goblin = makeCreature("c1", { name: "Goblin", library: "Monsters" });
    const wolf = makeCreature("c2", { name: "Wolf", library: "Monsters" });
    const beast = makeCreature("c3", { name: "Boar", library: "Beasts" });
    const unassigned = makeCreature("c4", { name: "Villager" });
    const state = withSecondWorkspace(
      makeState({
        creatures: [goblin, wolf, beast, unassigned],
        openCreatureIds: ["c1", "c3"],
        activeCreatureTabId: "c1",
        statBlockDrawerExpanded: true,
        trackers: [
          makeTracker("h1", { creatureId: "c1" }),
          makeTracker("h2", { creatureId: "c3" }),
          makeTracker("h3"),
        ],
      }),
      (session) => {
        session.openCreatureIds = ["c2"];
        session.activeCreatureTabId = "c2";
        session.statBlockDrawerExpanded = true;
        session.trackers = [
          makeTracker("h4", { creatureId: "c2" }),
          makeTracker("h5", { creatureId: "c3" }),
        ];
      },
    );
    const ogre = makeCreature("c5", { name: "Ogre", library: "monsters" });

    const replaced = dashboardReducer(state, {
      type: "IMPORT_CREATURES",
      imports: [{ library: "MONSTERS", creatures: [ogre], mode: "replace" }],
    });

    expect(replaced.library.creatures.map((creature) => creature.id)).toEqual([
      "c3",
      "c4",
      "c5",
    ]);
    expect(
      replaced.library.creatures.find((creature) => creature.id === "c5")?.library,
    ).toBe("Monsters");
    expect(replaced.library.creatures[0]).toEqual(beast);
    expect(replaced.library.creatures[1]).toEqual(unassigned);

    const first = replaced.workspaces[0].session;
    expect(first.openCreatureIds).toEqual(["c3"]);
    expect(first.activeCreatureTabId).toBe("c3");
    expect(first.statBlockDrawerExpanded).toBe(true);
    expect(first.trackers[0].creatureId).toBeUndefined();
    expect(first.trackers[1].creatureId).toBe("c3");
    expect(first.trackers[2].creatureId).toBeUndefined();

    const second = replaced.workspaces[1].session;
    expect(second.openCreatureIds).toEqual([]);
    expect(second.activeCreatureTabId).toBeNull();
    expect(second.statBlockDrawerExpanded).toBe(false);
    expect(second.trackers[0].creatureId).toBeUndefined();
    expect(second.trackers[1].creatureId).toBe("c3");
    expect(state.library.creatures).toHaveLength(4);
  });

  it("creates and appends creature libraries with canonical names", () => {
    const goblin = makeCreature("c1", { name: "Goblin", library: "Monsters" });
    const state = makeState({ creatures: [goblin] });
    const kobold = makeCreature("c6", { name: "Kobold", library: "wrong" });
    const ghost = makeCreature("c7", { name: "Ghost", library: "wrong" });

    const next = dashboardReducer(state, {
      type: "IMPORT_CREATURES",
      imports: [
        { library: "monsters", creatures: [kobold], mode: "append" },
        { library: "Undead", creatures: [ghost], mode: "create" },
      ],
    });

    expect(next.library.creatures.map((creature) => creature.id)).toEqual([
      "c1",
      "c6",
      "c7",
    ]);
    expect(next.library.creatures[1].library).toBe("Monsters");
    expect(next.library.creatures[2].library).toBe("Undead");
    expect(next.workspaces[0]).toBe(state.workspaces[0]);
    expect(
      dashboardReducer(state, { type: "IMPORT_CREATURES", imports: [] }),
    ).toBe(state);
  });
});
