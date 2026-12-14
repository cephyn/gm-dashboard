import type {
  AppDocument,
  Creature,
  HealthTracker,
  PanelSizeKey,
  RandomTable,
  RollResult,
  SessionState,
  Timer,
  TimerGroup,
} from "./types";

export type DashboardAction =
  | { type: "HYDRATE"; document: AppDocument }
  | { type: "ADD_TABLE"; table: RandomTable }
  | { type: "UPDATE_TABLE"; table: RandomTable }
  | { type: "DELETE_TABLE"; id: string }
  | { type: "ADD_CREATURE"; creature: Creature }
  | { type: "UPDATE_CREATURE"; creature: Creature }
  | { type: "DELETE_CREATURE"; id: string }
  | { type: "ADD_ACTIVE_TABLE"; tableId: string }
  | { type: "REMOVE_ACTIVE_TABLE"; tableId: string }
  | { type: "SET_TABLE_RESULT"; tableId: string; result: RollResult }
  | { type: "OPEN_CREATURE_TAB"; creatureId: string }
  | { type: "SELECT_CREATURE_TAB"; creatureId: string }
  | { type: "TOGGLE_CREATURE_DRAWER" }
  | { type: "CLOSE_CREATURE_TAB"; creatureId: string }
  | { type: "ADD_TRACKER"; tracker: HealthTracker }
  | { type: "UPDATE_TRACKER"; tracker: HealthTracker }
  | { type: "ADJUST_TRACKER"; id: string; delta: number }
  | { type: "RESET_TRACKER"; id: string }
  | { type: "REMOVE_TRACKER"; id: string }
  | { type: "ADD_TIMER"; timer: Timer }
  | { type: "ADD_TIMER_GROUP"; group: TimerGroup }
  | { type: "UPDATE_TIMER"; timer: Timer }
  | { type: "START_TIMER"; id: string; now: number }
  | { type: "PAUSE_TIMER"; id: string; now: number }
  | { type: "RESET_TIMER"; id: string }
  | { type: "ADJUST_TIMER"; id: string; deltaMs: number }
  | { type: "ADJUST_INCREMENTAL_TIMER"; id: string; delta: -1 | 1 }
  | { type: "ADJUST_TIMER_GROUP"; groupId: string; delta: -1 | 1 }
  | { type: "TOGGLE_TIMER_MUTED"; id: string }
  | { type: "TICK_TIMERS"; now: number }
  | { type: "REMOVE_TIMER"; id: string }
  | { type: "SET_PANEL_SIZE"; panel: PanelSizeKey; size: number };

function withSession(state: AppDocument, session: SessionState): AppDocument {
  return { ...state, session };
}

function timerGroupId(timer: Timer): string | undefined {
  return timer.type === "incremental" ? timer.groupId : undefined;
}

function timersEqual(a: Timer, b: Timer): boolean {
  return (
    a.type === b.type &&
    timerGroupId(a) === timerGroupId(b) &&
    (a.type !== "incremental" ||
      (b.type === "incremental" && a.initialValue === b.initialValue && a.value === b.value)) &&
    a.id === b.id &&
    a.name === b.name &&
    a.durationMs === b.durationMs &&
    a.remainingMs === b.remainingMs &&
    a.status === b.status &&
    a.endsAt === b.endsAt &&
    a.muted === b.muted
  );
}

function updateTimer(
  state: AppDocument,
  id: string,
  update: (timer: Timer) => Timer,
): AppDocument {
  const index = state.session.timers.findIndex((timer) => timer.id === id);
  if (index === -1) return state;
  const current = state.session.timers[index];
  const next = update(current);
  if (timersEqual(current, next)) return state;
  const timers = state.session.timers.slice();
  timers[index] = next;
  return withSession(state, { ...state.session, timers });
}

function pruneTimerGroups(
  state: AppDocument,
  candidateGroupIds: Array<string | undefined>,
): AppDocument {
  const candidates = new Set(
    candidateGroupIds.filter((id): id is string => id !== undefined),
  );
  if (candidates.size === 0) return state;
  const used = new Set(
    state.session.timers
      .map(timerGroupId)
      .filter((id): id is string => id !== undefined),
  );
  const timerGroups = state.session.timerGroups.filter(
    (group) => used.has(group.id) || !candidates.has(group.id),
  );
  if (timerGroups.length === state.session.timerGroups.length) return state;
  return withSession(state, { ...state.session, timerGroups });
}

function closeCreatureTab(session: SessionState, creatureId: string): SessionState {
  const index = session.openCreatureIds.indexOf(creatureId);
  if (index === -1) return session;
  const openCreatureIds = session.openCreatureIds.filter((id) => id !== creatureId);
  let activeCreatureTabId = session.activeCreatureTabId;
  let statBlockDrawerExpanded = session.statBlockDrawerExpanded;
  if (activeCreatureTabId === creatureId) {
    if (openCreatureIds.length === 0) {
      activeCreatureTabId = null;
      statBlockDrawerExpanded = false;
    } else {
      activeCreatureTabId = openCreatureIds[Math.min(index, openCreatureIds.length - 1)];
    }
  }
  return { ...session, openCreatureIds, activeCreatureTabId, statBlockDrawerExpanded };
}

export function dashboardReducer(state: AppDocument, action: DashboardAction): AppDocument {
  switch (action.type) {
    case "HYDRATE":
      return action.document;

    case "ADD_TABLE":
      return {
        ...state,
        library: { ...state.library, tables: [...state.library.tables, action.table] },
      };

    case "UPDATE_TABLE": {
      const index = state.library.tables.findIndex((table) => table.id === action.table.id);
      if (index === -1 || state.library.tables[index] === action.table) return state;
      const tables = state.library.tables.slice();
      tables[index] = action.table;
      return { ...state, library: { ...state.library, tables } };
    }

    case "DELETE_TABLE": {
      if (!state.library.tables.some((table) => table.id === action.id)) return state;
      const tables = state.library.tables.filter((table) => table.id !== action.id);
      const activeTableIds = state.session.activeTableIds.filter((id) => id !== action.id);
      const tableResults: Record<string, RollResult> = { ...state.session.tableResults };
      delete tableResults[action.id];
      return {
        ...state,
        library: { ...state.library, tables },
        session: { ...state.session, activeTableIds, tableResults },
      };
    }

    case "ADD_CREATURE":
      return {
        ...state,
        library: { ...state.library, creatures: [...state.library.creatures, action.creature] },
      };

    case "UPDATE_CREATURE": {
      const index = state.library.creatures.findIndex(
        (creature) => creature.id === action.creature.id,
      );
      if (index === -1 || state.library.creatures[index] === action.creature) return state;
      const creatures = state.library.creatures.slice();
      creatures[index] = action.creature;
      return { ...state, library: { ...state.library, creatures } };
    }

    case "DELETE_CREATURE": {
      if (!state.library.creatures.some((creature) => creature.id === action.id)) return state;
      const creatures = state.library.creatures.filter((creature) => creature.id !== action.id);
      let session = closeCreatureTab(state.session, action.id);
      if (session.trackers.some((tracker) => tracker.creatureId === action.id)) {
        session = {
          ...session,
          trackers: session.trackers.map((tracker) =>
            tracker.creatureId === action.id ? { ...tracker, creatureId: undefined } : tracker,
          ),
        };
      }
      return { ...state, library: { ...state.library, creatures }, session };
    }

    case "ADD_ACTIVE_TABLE": {
      if (!state.library.tables.some((table) => table.id === action.tableId)) return state;
      if (state.session.activeTableIds.includes(action.tableId)) return state;
      return withSession(state, {
        ...state.session,
        activeTableIds: [...state.session.activeTableIds, action.tableId],
      });
    }

    case "REMOVE_ACTIVE_TABLE": {
      if (!state.session.activeTableIds.includes(action.tableId)) return state;
      return withSession(state, {
        ...state.session,
        activeTableIds: state.session.activeTableIds.filter((id) => id !== action.tableId),
      });
    }

    case "SET_TABLE_RESULT": {
      if (!state.session.activeTableIds.includes(action.tableId)) return state;
      const existing = state.session.tableResults[action.tableId];
      if (
        existing &&
        existing.entryId === action.result.entryId &&
        existing.text === action.result.text &&
        existing.rolledAt === action.result.rolledAt
      ) {
        return state;
      }
      return withSession(state, {
        ...state.session,
        tableResults: { ...state.session.tableResults, [action.tableId]: action.result },
      });
    }

    case "OPEN_CREATURE_TAB": {
      const isOpen = state.session.openCreatureIds.includes(action.creatureId);
      if (
        isOpen &&
        state.session.activeCreatureTabId === action.creatureId &&
        state.session.statBlockDrawerExpanded
      ) {
        return state;
      }
      return withSession(state, {
        ...state.session,
        openCreatureIds: isOpen
          ? state.session.openCreatureIds
          : [...state.session.openCreatureIds, action.creatureId],
        activeCreatureTabId: action.creatureId,
        statBlockDrawerExpanded: true,
      });
    }

    case "SELECT_CREATURE_TAB": {
      if (!state.session.openCreatureIds.includes(action.creatureId)) return state;
      if (
        state.session.activeCreatureTabId === action.creatureId &&
        state.session.statBlockDrawerExpanded
      ) {
        return state;
      }
      return withSession(state, {
        ...state.session,
        activeCreatureTabId: action.creatureId,
        statBlockDrawerExpanded: true,
      });
    }

    case "TOGGLE_CREATURE_DRAWER": {
      if (state.session.openCreatureIds.length === 0) return state;
      return withSession(state, {
        ...state.session,
        statBlockDrawerExpanded: !state.session.statBlockDrawerExpanded,
      });
    }

    case "CLOSE_CREATURE_TAB": {
      const session = closeCreatureTab(state.session, action.creatureId);
      if (session === state.session) return state;
      return withSession(state, session);
    }

    case "ADD_TRACKER":
      return withSession(state, {
        ...state.session,
        trackers: [...state.session.trackers, action.tracker],
      });

    case "UPDATE_TRACKER": {
      const index = state.session.trackers.findIndex(
        (tracker) => tracker.id === action.tracker.id,
      );
      if (index === -1 || state.session.trackers[index] === action.tracker) return state;
      const trackers = state.session.trackers.slice();
      trackers[index] = action.tracker;
      return withSession(state, { ...state.session, trackers });
    }

    case "ADJUST_TRACKER": {
      const index = state.session.trackers.findIndex((tracker) => tracker.id === action.id);
      if (index === -1 || action.delta === 0) return state;
      const current = state.session.trackers[index];
      const trackers = state.session.trackers.slice();
      trackers[index] = { ...current, current: current.current + action.delta };
      return withSession(state, { ...state.session, trackers });
    }

    case "RESET_TRACKER": {
      const index = state.session.trackers.findIndex((tracker) => tracker.id === action.id);
      if (index === -1) return state;
      const current = state.session.trackers[index];
      if (current.current === current.max) return state;
      const trackers = state.session.trackers.slice();
      trackers[index] = { ...current, current: current.max };
      return withSession(state, { ...state.session, trackers });
    }

    case "REMOVE_TRACKER": {
      if (!state.session.trackers.some((tracker) => tracker.id === action.id)) return state;
      return withSession(state, {
        ...state.session,
        trackers: state.session.trackers.filter((tracker) => tracker.id !== action.id),
      });
    }

    case "ADD_TIMER":
      return withSession(state, {
        ...state.session,
        timers: [...state.session.timers, action.timer],
      });

    case "ADD_TIMER_GROUP": {
      if (state.session.timerGroups.some((group) => group.id === action.group.id)) {
        return state;
      }
      return withSession(state, {
        ...state.session,
        timerGroups: [...state.session.timerGroups, action.group],
      });
    }

    case "UPDATE_TIMER": {
      const previous = state.session.timers.find((timer) => timer.id === action.timer.id);
      if (!previous) return state;
      const updated = updateTimer(state, action.timer.id, (timer) => {
        if (action.timer.type === "incremental") {
          if (timer.type !== "incremental" || action.timer.initialValue !== timer.initialValue) {
            return { ...action.timer, value: action.timer.initialValue };
          }
          return { ...action.timer, value: timer.value };
        }
        if (action.timer.durationMs !== timer.durationMs) {
          return {
            ...action.timer,
            status: "idle",
            remainingMs: action.timer.durationMs,
            endsAt: undefined,
          };
        }
        return {
          ...action.timer,
          status: timer.status,
          remainingMs: timer.remainingMs,
          endsAt: timer.endsAt,
        };
      });
      if (updated === state) return state;
      return pruneTimerGroups(updated, [
        timerGroupId(previous),
        timerGroupId(action.timer),
      ]);
    }

    case "START_TIMER":
      return updateTimer(state, action.id, (timer) => {
        if (timer.type === "incremental") return timer;
        if (timer.status !== "idle" && timer.status !== "paused") return timer;
        return { ...timer, status: "running", endsAt: action.now + timer.remainingMs };
      });

    case "PAUSE_TIMER":
      return updateTimer(state, action.id, (timer) => {
        if (timer.type === "incremental") return timer;
        if (timer.status !== "running") return timer;
        const remaining =
          timer.endsAt !== undefined
            ? Math.max(0, timer.endsAt - action.now)
            : Math.max(0, timer.remainingMs);
        if (remaining <= 0) {
          return { ...timer, remainingMs: 0, status: "finished", endsAt: undefined };
        }
        return { ...timer, remainingMs: remaining, status: "paused", endsAt: undefined };
      });

    case "RESET_TIMER":
      return updateTimer(state, action.id, (timer) =>
        timer.type === "incremental"
          ? { ...timer, value: timer.initialValue }
          : {
              ...timer,
              status: "idle",
              remainingMs: timer.durationMs,
              endsAt: undefined,
            },
      );

    case "ADJUST_TIMER":
      return updateTimer(state, action.id, (timer) => {
        if (timer.type === "incremental") return timer;
        if (timer.status !== "idle" && timer.status !== "paused") return timer;
        const remaining = Math.min(
          timer.durationMs,
          Math.max(0, timer.remainingMs + action.deltaMs),
        );
        if (remaining <= 0) {
          return { ...timer, remainingMs: 0, status: "finished", endsAt: undefined };
        }
        return { ...timer, remainingMs: remaining, endsAt: undefined };
      });

    case "ADJUST_INCREMENTAL_TIMER":
      return updateTimer(state, action.id, (timer) => {
        if (timer.type !== "incremental") return timer;
        const value = timer.value + action.delta;
        if (value < 0 || !Number.isSafeInteger(value)) return timer;
        return { ...timer, value };
      });

    case "ADJUST_TIMER_GROUP": {
      if (!state.session.timerGroups.some((group) => group.id === action.groupId)) {
        return state;
      }
      let changed = false;
      const timers = state.session.timers.map((timer) => {
        if (timer.type !== "incremental" || timer.groupId !== action.groupId) return timer;
        const value = timer.value + action.delta;
        if (value < 0 || !Number.isSafeInteger(value)) return timer;
        changed = true;
        return { ...timer, value };
      });
      if (!changed) return state;
      return withSession(state, { ...state.session, timers });
    }

    case "TOGGLE_TIMER_MUTED":
      return updateTimer(state, action.id, (timer) => ({ ...timer, muted: !timer.muted }));

    case "TICK_TIMERS": {
      let changed = false;
      const timers = state.session.timers.map((timer): Timer => {
        if (
          timer.type !== "incremental" &&
          timer.status === "running" &&
          timer.endsAt !== undefined &&
          timer.endsAt <= action.now
        ) {
          changed = true;
          return { ...timer, remainingMs: 0, status: "finished", endsAt: undefined };
        }
        return timer;
      });
      if (!changed) return state;
      return withSession(state, { ...state.session, timers });
    }

    case "REMOVE_TIMER": {
      const removed = state.session.timers.find((timer) => timer.id === action.id);
      if (!removed) return state;
      const next = withSession(state, {
        ...state.session,
        timers: state.session.timers.filter((timer) => timer.id !== action.id),
      });
      return pruneTimerGroups(next, [timerGroupId(removed)]);
    }

    case "SET_PANEL_SIZE": {
      if (!Number.isFinite(action.size)) return state;
      const size = Math.round(action.size);
      if (size <= 0 || state.session.panelSizes[action.panel] === size) return state;
      return withSession(state, {
        ...state.session,
        panelSizes: { ...state.session.panelSizes, [action.panel]: size },
      });
    }

    default:
      return state;
  }
}
