import { describe, expect, it } from "vitest";
import {
  createCreature,
  createEmptyDocument,
  createIncrementalTimer,
  createRandomTable,
  createTimer,
  createTracker,
} from "./document";
import { dashboardReducer } from "./reducer";
import type {
  AppDocument,
  ClockTimer,
  Creature,
  HealthTracker,
  RandomTable,
  RollResult,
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
  const base = createEmptyDocument();
  return {
    ...base,
    library: {
      tables: init.tables ?? [],
      creatures: init.creatures ?? [],
    },
    session: {
      ...base.session,
      timers: init.timers ?? [],
      timerGroups: init.timerGroups ?? [],
      activeTableIds: init.activeTableIds ?? [],
      tableResults: init.tableResults ?? {},
      trackers: init.trackers ?? [],
      openCreatureIds: init.openCreatureIds ?? [],
      activeCreatureTabId: init.activeCreatureTabId ?? null,
      statBlockDrawerExpanded: init.statBlockDrawerExpanded ?? false,
    },
  };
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
    expect(next.session.activeTableIds).toEqual(["t2"]);
    expect(next.session.tableResults).toEqual({ t2: resultB });
    expect(next.session.tableResults).not.toBe(state.session.tableResults);
    expect(state.session.tableResults).toEqual({ t1: resultA, t2: resultB });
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
    expect(added.session.activeTableIds).toEqual(["t1", "t2"]);

    const removed = dashboardReducer(state, { type: "REMOVE_ACTIVE_TABLE", tableId: "t1" });
    expect(removed.session.activeTableIds).toEqual([]);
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
    expect(next.session.tableResults).toEqual({ t1: resultA });

    const latest = dashboardReducer(next, {
      type: "SET_TABLE_RESULT",
      tableId: "t1",
      result: resultB,
    });
    expect(latest.session.tableResults).toEqual({ t1: resultB });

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
    expect(opened.session).toMatchObject({
      openCreatureIds: ["c1"],
      activeCreatureTabId: "c1",
      statBlockDrawerExpanded: true,
    });
    expect(
      dashboardReducer(opened, { type: "OPEN_CREATURE_TAB", creatureId: "c1" }),
    ).toBe(opened);

    const second = dashboardReducer(opened, { type: "OPEN_CREATURE_TAB", creatureId: "c2" });
    expect(second.session.openCreatureIds).toEqual(["c1", "c2"]);
    expect(second.session.activeCreatureTabId).toBe("c2");

    const collapsed = {
      ...second,
      session: { ...second.session, statBlockDrawerExpanded: false },
    };
    const reopened = dashboardReducer(collapsed, { type: "OPEN_CREATURE_TAB", creatureId: "c1" });
    expect(reopened.session.openCreatureIds).toEqual(["c1", "c2"]);
    expect(reopened.session.activeCreatureTabId).toBe("c1");
    expect(reopened.session.statBlockDrawerExpanded).toBe(true);
  });

  it("selects an open tab and expands the drawer", () => {
    const state = makeState({
      creatures: [makeCreature("c1"), makeCreature("c2")],
      openCreatureIds: ["c1", "c2"],
      activeCreatureTabId: "c1",
      statBlockDrawerExpanded: false,
    });

    const next = dashboardReducer(state, { type: "SELECT_CREATURE_TAB", creatureId: "c2" });
    expect(next.session.activeCreatureTabId).toBe("c2");
    expect(next.session.statBlockDrawerExpanded).toBe(true);
    expect(
      dashboardReducer(state, { type: "SELECT_CREATURE_TAB", creatureId: "missing" }),
    ).toBe(state);
  });

  it("toggles the drawer only when tabs exist", () => {
    const expandedState = makeState({ openCreatureIds: ["c1"] });
    const expanded = dashboardReducer(expandedState, { type: "TOGGLE_CREATURE_DRAWER" });
    expect(expanded.session.statBlockDrawerExpanded).toBe(true);
    const collapsed = dashboardReducer(expanded, { type: "TOGGLE_CREATURE_DRAWER" });
    expect(collapsed.session.statBlockDrawerExpanded).toBe(false);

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
    expect(next.session.openCreatureIds).toEqual(["c1", "c3"]);
    expect(next.session.activeCreatureTabId).toBe("c3");
    expect(next.session.statBlockDrawerExpanded).toBe(true);
  });

  it("retains the active tab when closing an inactive tab", () => {
    const state = makeState({
      openCreatureIds: ["c1", "c2"],
      activeCreatureTabId: "c1",
      statBlockDrawerExpanded: true,
    });

    const next = dashboardReducer(state, { type: "CLOSE_CREATURE_TAB", creatureId: "c2" });
    expect(next.session.openCreatureIds).toEqual(["c1"]);
    expect(next.session.activeCreatureTabId).toBe("c1");
    expect(next.session.statBlockDrawerExpanded).toBe(true);
  });

  it("clears the active tab and collapses when closing the last tab", () => {
    const state = makeState({
      creatures: [makeCreature("c1")],
      openCreatureIds: ["c1"],
      activeCreatureTabId: "c1",
      statBlockDrawerExpanded: true,
    });

    const next = dashboardReducer(state, { type: "CLOSE_CREATURE_TAB", creatureId: "c1" });
    expect(next.session.openCreatureIds).toEqual([]);
    expect(next.session.activeCreatureTabId).toBeNull();
    expect(next.session.statBlockDrawerExpanded).toBe(false);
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
    expect(next.session.openCreatureIds).toEqual(["c1"]);
    expect(next.session.activeCreatureTabId).toBe("c1");
    expect(next.session.statBlockDrawerExpanded).toBe(true);
    expect(next.session.trackers).toHaveLength(3);
    expect(next.session.trackers[0].creatureId).toBeUndefined();
    expect("creatureId" in next.session.trackers[0]).toBe(true);
    expect(next.session.trackers[1].creatureId).toBe("c1");
    expect(next.session.trackers[2].creatureId).toBeUndefined();
    expect(dashboardReducer(state, { type: "DELETE_CREATURE", id: "missing" })).toBe(state);
  });
});

describe("trackers", () => {
  it("always appends trackers even with the same name or creature link", () => {
    const first = makeTracker("h1", { name: "Goblin", creatureId: "c1", max: 9, current: 9 });
    const second = makeTracker("h2", { name: "Goblin", creatureId: "c1", max: 9, current: 9 });
    const state = makeState({ trackers: [first] });

    const next = dashboardReducer(state, { type: "ADD_TRACKER", tracker: second });
    expect(next.session.trackers).toEqual([first, second]);
    expect(next.session.trackers).toHaveLength(2);
  });

  it("adjusts trackers with signed deltas and never clamps", () => {
    const tracker = makeTracker("h1", { max: 10, current: 8, step: 2 });
    const state = makeState({ trackers: [tracker] });

    const damaged = dashboardReducer(state, { type: "ADJUST_TRACKER", id: "h1", delta: -15 });
    expect(damaged.session.trackers[0].current).toBe(-7);

    const healed = dashboardReducer(damaged, { type: "ADJUST_TRACKER", id: "h1", delta: 3 });
    expect(healed.session.trackers[0].current).toBe(-4);

    const aboveMax = dashboardReducer(state, { type: "ADJUST_TRACKER", id: "h1", delta: 5 });
    expect(aboveMax.session.trackers[0].current).toBe(13);
    expect(dashboardReducer(state, { type: "ADJUST_TRACKER", id: "missing", delta: -1 })).toBe(
      state,
    );
  });

  it("resets a tracker to its maximum", () => {
    const state = makeState({
      trackers: [makeTracker("h1", { max: 10, current: -4 })],
    });

    const next = dashboardReducer(state, { type: "RESET_TRACKER", id: "h1" });
    expect(next.session.trackers[0].current).toBe(10);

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
    expect(next.session.trackers).toEqual([updated, second]);
    expect(
      dashboardReducer(state, { type: "UPDATE_TRACKER", tracker: makeTracker("missing") }),
    ).toBe(state);

    const removed = dashboardReducer(state, { type: "REMOVE_TRACKER", id: "h1" });
    expect(removed.session.trackers).toEqual([second]);
    expect(dashboardReducer(state, { type: "REMOVE_TRACKER", id: "missing" })).toBe(state);
  });
});

describe("timers", () => {
  it("adds timer groups and ignores duplicate group ids", () => {
    const state = makeState();
    const group = { id: "g1", name: "Initiative" };
    const next = dashboardReducer(state, { type: "ADD_TIMER_GROUP", group });
    expect(next.session.timerGroups).toEqual([group]);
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
    expect(increased.session.timers[0]).toMatchObject({ id: "a", value: 3 });
    expect(increased.session.timers[1]).toMatchObject({ id: "b", value: 1 });
    expect(increased.session.timers[2]).toBe(other);
    expect(increased.session.timers[3]).toBe(clock);

    const decreased = dashboardReducer(state, {
      type: "ADJUST_TIMER_GROUP",
      groupId: "g1",
      delta: -1,
    });
    expect(decreased.session.timers[0]).toMatchObject({ id: "a", value: 1 });
    expect(decreased.session.timers[1]).toBe(atZero);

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
    expect(incremented.session.timers[0]).toMatchObject({
      id: "max",
      value: Number.MAX_SAFE_INTEGER,
    });
    expect(incremented.session.timers[1]).toMatchObject({ id: "low", value: 2 });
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
    expect(removedOne.session.timerGroups).toEqual(groups);

    const removedLast = dashboardReducer(removedOne, { type: "REMOVE_TIMER", id: "b" });
    expect(removedLast.session.timerGroups).toEqual([groups[1]]);

    const moved = dashboardReducer(state, {
      type: "UPDATE_TIMER",
      timer: { ...first, groupId: "g2" },
    });
    expect(moved.session.timerGroups).toEqual(groups);
    const movedLast = dashboardReducer(removedOne, {
      type: "UPDATE_TIMER",
      timer: { ...second, groupId: "g2" },
    });
    expect(movedLast.session.timerGroups).toEqual([groups[1]]);
    expect(movedLast.session.timers[1]).toMatchObject({ id: "c", value: 3 });

    const ungrouped = dashboardReducer(removedOne, {
      type: "UPDATE_TIMER",
      timer: { ...second, groupId: undefined },
    });
    expect(ungrouped.session.timerGroups).toEqual([groups[1]]);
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
      type: "ADJUST_TIMER", id: "counter", deltaMs: 10000,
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
    expect(next.session.timers).toEqual([first, second]);
  });

  it("starts idle and paused timers and ignores running or finished timers", () => {
    const idle = makeTimer("tm1", {
      durationMs: 60_000,
      remainingMs: 60_000,
      status: "idle",
    });
    const state = makeState({ timers: [idle] });

    const started = dashboardReducer(state, { type: "START_TIMER", id: "tm1", now: 1_000 });
    expect(started.session.timers[0]).toMatchObject({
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
    expect(resumed.session.timers[0]).toMatchObject({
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
    expect(paused.session.timers[0]).toMatchObject({
      status: "paused",
      remainingMs: 6_000,
      endsAt: undefined,
    });

    const finished = dashboardReducer(state, { type: "PAUSE_TIMER", id: "tm1", now: 10_000 });
    expect(finished.session.timers[0]).toMatchObject({
      status: "finished",
      remainingMs: 0,
      endsAt: undefined,
    });
    expect(finished.session.timers[0].endsAt).toBeUndefined();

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
    expect(reset.session.timers[0]).toMatchObject({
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

  it("adjusts idle and paused timers within bounds and ignores running or finished ones", () => {
    const paused = makeTimer("tm1", {
      durationMs: 60_000,
      remainingMs: 30_000,
      status: "paused",
    });
    const state = makeState({ timers: [paused] });

    const added = dashboardReducer(state, { type: "ADJUST_TIMER", id: "tm1", deltaMs: 20_000 });
    expect(added.session.timers[0]).toMatchObject({ remainingMs: 50_000, status: "paused" });

    const maxed = dashboardReducer(state, { type: "ADJUST_TIMER", id: "tm1", deltaMs: 90_000 });
    expect(maxed.session.timers[0]).toMatchObject({ remainingMs: 60_000, status: "paused" });

    const finished = dashboardReducer(state, { type: "ADJUST_TIMER", id: "tm1", deltaMs: -60_000 });
    expect(finished.session.timers[0]).toMatchObject({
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
    });
    expect(idleAdjusted.session.timers[0]).toMatchObject({ remainingMs: 50_000, status: "idle" });

    const running = makeTimer("tm3", {
      durationMs: 60_000,
      remainingMs: 30_000,
      status: "running",
      endsAt: 50_000,
    });
    const runningState = makeState({ timers: [running] });
    expect(
      dashboardReducer(runningState, { type: "ADJUST_TIMER", id: "tm3", deltaMs: 10_000 }),
    ).toBe(runningState);

    const finishedTimer = makeTimer("tm4", {
      durationMs: 60_000,
      remainingMs: 0,
      status: "finished",
    });
    const finishedState = makeState({ timers: [finishedTimer] });
    expect(
      dashboardReducer(finishedState, { type: "ADJUST_TIMER", id: "tm4", deltaMs: 10_000 }),
    ).toBe(finishedState);

    expect(dashboardReducer(state, { type: "ADJUST_TIMER", id: "missing", deltaMs: -1 })).toBe(
      state,
    );
    expect(dashboardReducer(state, { type: "ADJUST_TIMER", id: "tm1", deltaMs: 0 })).toBe(state);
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
    expect(ticked.session.timers[0]).toMatchObject({
      status: "finished",
      remainingMs: 0,
    });
    expect(ticked.session.timers[0].endsAt).toBeUndefined();
    expect(ticked.session.timers[1]).toBe(paused);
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
    expect(preserved.session.timers[0]).toMatchObject({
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
    expect(reset.session.timers[0]).toMatchObject({
      name: "New",
      durationMs: 30_000,
      remainingMs: 30_000,
      status: "idle",
      endsAt: undefined,
      muted: true,
    });
    expect(reset.session.timers[0].endsAt).toBeUndefined();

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
    expect(muted.session.timers[0].muted).toBe(true);
    const unmuted = dashboardReducer(muted, { type: "TOGGLE_TIMER_MUTED", id: "tm1" });
    expect(unmuted.session.timers[0].muted).toBe(false);
    expect(dashboardReducer(state, { type: "TOGGLE_TIMER_MUTED", id: "missing" })).toBe(state);

    const removed = dashboardReducer(state, { type: "REMOVE_TIMER", id: "tm1" });
    expect(removed.session.timers).toEqual([second]);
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
    expect(resized.session.panelSizes).toEqual({ sidebarWidth: 312 });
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
    expect(next.session.panelSizes).toEqual({ sidebarWidth: 312, topHeight: 180 });
  });
});

describe("HYDRATE", () => {
  it("returns the supplied document", () => {
    const supplied = makeState({ tables: [makeTable("t1")] });
    expect(dashboardReducer(makeState(), { type: "HYDRATE", document: supplied })).toBe(supplied);
  });
});
