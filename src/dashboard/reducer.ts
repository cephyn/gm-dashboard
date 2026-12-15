import { activeWorkspace, createWorkspace } from "./document";
import { isColorMode } from "./colorMode";
import { isWorkspaceTheme, workspaceTheme } from "./themes";
import type {
  AppDocument,
  ColorMode,
  Creature,
  HealthTracker,
  PanelSizeKey,
  RandomTable,
  RandomTableEntry,
  RollResult,
  SessionState,
  Timer,
  TimerGroup,
  Workspace,
  WorkspaceTheme,
} from "./types";

export type ImportMode = "create" | "replace" | "append";

export type TableImport =
  | { mode: "create"; table: RandomTable }
  | {
      mode: "replace" | "append";
      tableId: string;
      entries: RandomTableEntry[];
    };

export type CreatureImport = {
  library: string;
  creatures: Creature[];
  mode: ImportMode;
};

export type DashboardAction =
  | { type: "HYDRATE"; document: AppDocument }
  | { type: "SWITCH_WORKSPACE"; id: string }
  | { type: "CREATE_WORKSPACE"; id: string; name: string }
  | { type: "SAVE_WORKSPACE_AS"; id: string; name: string }
  | { type: "RENAME_WORKSPACE"; id: string; name: string }
  | { type: "SET_WORKSPACE_THEME"; id: string; theme: WorkspaceTheme }
  | { type: "SET_WORKSPACE_COLOR_MODE"; id: string; mode: ColorMode }
  | { type: "DELETE_WORKSPACE"; id: string }
  | { type: "ADD_TABLE"; table: RandomTable }
  | { type: "UPDATE_TABLE"; table: RandomTable }
  | { type: "DELETE_TABLE"; id: string }
  | { type: "ADD_CREATURE"; creature: Creature }
  | { type: "UPDATE_CREATURE"; creature: Creature }
  | { type: "DELETE_CREATURE"; id: string }
  | { type: "IMPORT_TABLES"; imports: TableImport[] }
  | { type: "IMPORT_CREATURES"; imports: CreatureImport[] }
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
  | { type: "ADJUST_TIMER"; id: string; deltaMs: number; now: number }
  | { type: "ADJUST_INCREMENTAL_TIMER"; id: string; delta: -1 | 1 }
  | { type: "ADJUST_TIMER_GROUP"; groupId: string; delta: -1 | 1 }
  | { type: "TOGGLE_TIMER_MUTED"; id: string }
  | { type: "TICK_TIMERS"; now: number }
  | { type: "REMOVE_TIMER"; id: string }
  | { type: "SET_PANEL_SIZE"; panel: PanelSizeKey; size: number };

function updateActiveSession(
  state: AppDocument,
  update: (session: SessionState) => SessionState,
): AppDocument {
  const workspace = activeWorkspace(state);
  const session = update(workspace.session);
  if (session === workspace.session) return state;
  return {
    ...state,
    workspaces: state.workspaces.map((candidate) =>
      candidate.id === workspace.id ? { ...candidate, session } : candidate,
    ),
  };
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
  session: SessionState,
  id: string,
  update: (timer: Timer) => Timer,
): SessionState {
  const index = session.timers.findIndex((timer) => timer.id === id);
  if (index === -1) return session;
  const current = session.timers[index];
  const next = update(current);
  if (timersEqual(current, next)) return session;
  const timers = session.timers.slice();
  timers[index] = next;
  return { ...session, timers };
}

function pruneTimerGroups(
  session: SessionState,
  candidateGroupIds: Array<string | undefined>,
): SessionState {
  const candidates = new Set(
    candidateGroupIds.filter((id): id is string => id !== undefined),
  );
  if (candidates.size === 0) return session;
  const used = new Set(
    session.timers
      .map(timerGroupId)
      .filter((id): id is string => id !== undefined),
  );
  const timerGroups = session.timerGroups.filter(
    (group) => used.has(group.id) || !candidates.has(group.id),
  );
  if (timerGroups.length === session.timerGroups.length) return session;
  return { ...session, timerGroups };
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

function removeTableFromSession(session: SessionState, tableId: string): SessionState {
  const hasActive = session.activeTableIds.includes(tableId);
  const hasResult = Object.prototype.hasOwnProperty.call(session.tableResults, tableId);
  if (!hasActive && !hasResult) return session;
  const activeTableIds = hasActive
    ? session.activeTableIds.filter((id) => id !== tableId)
    : session.activeTableIds;
  let tableResults = session.tableResults;
  if (hasResult) {
    tableResults = { ...session.tableResults };
    delete tableResults[tableId];
  }
  return { ...session, activeTableIds, tableResults };
}

function removeCreatureFromSession(session: SessionState, creatureId: string): SessionState {
  let next = closeCreatureTab(session, creatureId);
  if (next.trackers.some((tracker) => tracker.creatureId === creatureId)) {
    next = {
      ...next,
      trackers: next.trackers.map((tracker) =>
        tracker.creatureId === creatureId ? { ...tracker, creatureId: undefined } : tracker,
      ),
    };
  }
  return next;
}

function clearTableResult(session: SessionState, tableId: string): SessionState {
  if (!Object.prototype.hasOwnProperty.call(session.tableResults, tableId)) {
    return session;
  }
  const tableResults = { ...session.tableResults };
  delete tableResults[tableId];
  return { ...session, tableResults };
}

function applyTableImport(state: AppDocument, action: TableImport): AppDocument {
  if (action.mode === "create") {
    return {
      ...state,
      library: {
        ...state.library,
        tables: [...state.library.tables, action.table],
      },
    };
  }

  const index = state.library.tables.findIndex(
    (table) => table.id === action.tableId,
  );
  if (index === -1) return state;

  const existing = state.library.tables[index];
  const table: RandomTable = {
    ...existing,
    entries:
      action.mode === "replace"
        ? action.entries
        : [...existing.entries, ...action.entries],
  };
  const tables = state.library.tables.slice();
  tables[index] = table;

  if (action.mode !== "replace") {
    return { ...state, library: { ...state.library, tables } };
  }

  const workspaces = state.workspaces.map((workspace) => {
    const session = clearTableResult(workspace.session, action.tableId);
    return session === workspace.session ? workspace : { ...workspace, session };
  });

  return {
    ...state,
    library: { ...state.library, tables },
    workspaces,
  };
}

function applyCreatureImport(
  state: AppDocument,
  action: CreatureImport,
): AppDocument {
  const libraryName = action.library.trim();
  const libraryKey = libraryName.toLowerCase();
  if (libraryKey === "") return state;

  const matching = state.library.creatures.filter(
    (creature) => (creature.library?.trim().toLowerCase() ?? "") === libraryKey,
  );
  const canonicalLibrary = matching[0]?.library?.trim() || libraryName;
  const removedIds =
    action.mode === "replace"
      ? new Set(matching.map((creature) => creature.id))
      : new Set<string>();

  const creatures = [
    ...state.library.creatures.filter(
      (creature) => !removedIds.has(creature.id),
    ),
    ...action.creatures.map((creature) => ({
      ...creature,
      library: canonicalLibrary,
    })),
  ];

  let workspaces = state.workspaces;
  if (removedIds.size > 0) {
    workspaces = state.workspaces.map((workspace) => {
      let session = workspace.session;
      for (const id of removedIds) {
        session = removeCreatureFromSession(session, id);
      }
      return session === workspace.session ? workspace : { ...workspace, session };
    });
  }

  return {
    ...state,
    library: { ...state.library, creatures },
    workspaces,
  };
}

function appendAndActivateWorkspace(
  state: AppDocument,
  workspace: Workspace,
): AppDocument {
  return {
    ...state,
    workspaces: [...state.workspaces, workspace],
    activeWorkspaceId: workspace.id,
  };
}

function validWorkspaceName(
  state: AppDocument,
  id: string,
  name: string,
): string | null {
  const trimmed = name.trim();
  if (trimmed === "" || id.trim() === "") return null;
  if (state.workspaces.some((workspace) => workspace.id === id)) return null;
  return trimmed;
}

export function dashboardReducer(state: AppDocument, action: DashboardAction): AppDocument {
  switch (action.type) {
    case "HYDRATE":
      return action.document;

    case "SWITCH_WORKSPACE": {
      if (action.id === state.activeWorkspaceId) return state;
      if (!state.workspaces.some((workspace) => workspace.id === action.id)) return state;
      return { ...state, activeWorkspaceId: action.id };
    }

    case "CREATE_WORKSPACE": {
      const name = validWorkspaceName(state, action.id, action.name);
      if (name === null) return state;
      return appendAndActivateWorkspace(
        state,
        createWorkspace({ id: action.id, name }),
      );
    }

    case "SAVE_WORKSPACE_AS": {
      const name = validWorkspaceName(state, action.id, action.name);
      if (name === null) return state;
      const source = activeWorkspace(state);
      return appendAndActivateWorkspace(
        state,
        createWorkspace({
          id: action.id,
          name,
          theme: source.theme,
          colorMode: source.colorMode,
          session: structuredClone(source.session),
        }),
      );
    }

    case "RENAME_WORKSPACE": {
      const name = action.name.trim();
      if (!name) return state;
      const workspace = state.workspaces.find((candidate) => candidate.id === action.id);
      if (!workspace || workspace.name === name) return state;
      return {
        ...state,
        workspaces: state.workspaces.map((candidate) =>
          candidate.id === action.id ? { ...candidate, name } : candidate,
        ),
      };
    }

    case "DELETE_WORKSPACE": {
      const index = state.workspaces.findIndex((workspace) => workspace.id === action.id);
      if (index === -1 || state.workspaces.length <= 1) return state;
      const workspaces = state.workspaces.filter((workspace) => workspace.id !== action.id);
      let activeWorkspaceId = state.activeWorkspaceId;
      if (activeWorkspaceId === action.id) {
        activeWorkspaceId = workspaces[Math.min(index, workspaces.length - 1)].id;
      }
      return { ...state, workspaces, activeWorkspaceId };
    }

    case "SET_WORKSPACE_THEME": {
      if (!isWorkspaceTheme(action.theme)) return state;
      const workspace = state.workspaces.find((candidate) => candidate.id === action.id);
      if (!workspace || workspaceTheme(workspace) === action.theme) return state;
      return {
        ...state,
        workspaces: state.workspaces.map((candidate) =>
          candidate.id === action.id ? { ...candidate, theme: action.theme } : candidate,
        ),
      };
    }

    case "SET_WORKSPACE_COLOR_MODE": {
      if (!isColorMode(action.mode)) return state;
      const workspace = state.workspaces.find((candidate) => candidate.id === action.id);
      if (!workspace || workspace.colorMode === action.mode) return state;
      return {
        ...state,
        workspaces: state.workspaces.map((candidate) =>
          candidate.id === action.id ? { ...candidate, colorMode: action.mode } : candidate,
        ),
      };
    }

    case "ADD_TABLE":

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
      const workspaces = state.workspaces.map((workspace) => {
        const session = removeTableFromSession(workspace.session, action.id);
        return session === workspace.session ? workspace : { ...workspace, session };
      });
      return {
        ...state,
        library: { ...state.library, tables },
        workspaces,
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
      const workspaces = state.workspaces.map((workspace) => {
        const session = removeCreatureFromSession(workspace.session, action.id);
        return session === workspace.session ? workspace : { ...workspace, session };
      });
      return { ...state, library: { ...state.library, creatures }, workspaces };
    }

    case "ADD_ACTIVE_TABLE":
      return updateActiveSession(state, (session) => {
        if (!state.library.tables.some((table) => table.id === action.tableId)) return session;
        if (session.activeTableIds.includes(action.tableId)) return session;
        return {
          ...session,
          activeTableIds: [...session.activeTableIds, action.tableId],
        };
      });

    case "REMOVE_ACTIVE_TABLE":
      return updateActiveSession(state, (session) => {
        if (!session.activeTableIds.includes(action.tableId)) return session;
        return {
          ...session,
          activeTableIds: session.activeTableIds.filter((id) => id !== action.tableId),
        };
      });

    case "SET_TABLE_RESULT":
      return updateActiveSession(state, (session) => {
        if (!session.activeTableIds.includes(action.tableId)) return session;
        const existing = session.tableResults[action.tableId];
        if (
          existing &&
          existing.entryId === action.result.entryId &&
          existing.text === action.result.text &&
          existing.rolledAt === action.result.rolledAt
        ) {
          return session;
        }
        return {
          ...session,
          tableResults: { ...session.tableResults, [action.tableId]: action.result },
        };
      });

    case "OPEN_CREATURE_TAB":
      return updateActiveSession(state, (session) => {
        const isOpen = session.openCreatureIds.includes(action.creatureId);
        if (
          isOpen &&
          session.activeCreatureTabId === action.creatureId &&
          session.statBlockDrawerExpanded
        ) {
          return session;
        }
        return {
          ...session,
          openCreatureIds: isOpen
            ? session.openCreatureIds
            : [...session.openCreatureIds, action.creatureId],
          activeCreatureTabId: action.creatureId,
          statBlockDrawerExpanded: true,
        };
      });

    case "SELECT_CREATURE_TAB":
      return updateActiveSession(state, (session) => {
        if (!session.openCreatureIds.includes(action.creatureId)) return session;
        if (
          session.activeCreatureTabId === action.creatureId &&
          session.statBlockDrawerExpanded
        ) {
          return session;
        }
        return {
          ...session,
          activeCreatureTabId: action.creatureId,
          statBlockDrawerExpanded: true,
        };
      });

    case "TOGGLE_CREATURE_DRAWER":
      return updateActiveSession(state, (session) => {
        if (session.openCreatureIds.length === 0) return session;
        return {
          ...session,
          statBlockDrawerExpanded: !session.statBlockDrawerExpanded,
        };
      });

    case "CLOSE_CREATURE_TAB":
      return updateActiveSession(state, (session) =>
        closeCreatureTab(session, action.creatureId),
      );

    case "ADD_TRACKER":
      return updateActiveSession(state, (session) => ({
        ...session,
        trackers: [...session.trackers, action.tracker],
      }));

    case "UPDATE_TRACKER":
      return updateActiveSession(state, (session) => {
        const index = session.trackers.findIndex(
          (tracker) => tracker.id === action.tracker.id,
        );
        if (index === -1 || session.trackers[index] === action.tracker) return session;
        const trackers = session.trackers.slice();
        trackers[index] = action.tracker;
        return { ...session, trackers };
      });

    case "ADJUST_TRACKER":
      return updateActiveSession(state, (session) => {
        const index = session.trackers.findIndex((tracker) => tracker.id === action.id);
        if (index === -1 || action.delta === 0) return session;
        const current = session.trackers[index];
        const trackers = session.trackers.slice();
        trackers[index] = { ...current, current: current.current + action.delta };
        return { ...session, trackers };
      });

    case "RESET_TRACKER":
      return updateActiveSession(state, (session) => {
        const index = session.trackers.findIndex((tracker) => tracker.id === action.id);
        if (index === -1) return session;
        const current = session.trackers[index];
        if (current.current === current.max) return session;
        const trackers = session.trackers.slice();
        trackers[index] = { ...current, current: current.max };
        return { ...session, trackers };
      });

    case "REMOVE_TRACKER":
      return updateActiveSession(state, (session) => {
        if (!session.trackers.some((tracker) => tracker.id === action.id)) return session;
        return {
          ...session,
          trackers: session.trackers.filter((tracker) => tracker.id !== action.id),
        };
      });

    case "ADD_TIMER":
      return updateActiveSession(state, (session) => ({
        ...session,
        timers: [...session.timers, action.timer],
      }));

    case "ADD_TIMER_GROUP":
      return updateActiveSession(state, (session) => {
        if (session.timerGroups.some((group) => group.id === action.group.id)) {
          return session;
        }
        return {
          ...session,
          timerGroups: [...session.timerGroups, action.group],
        };
      });

    case "UPDATE_TIMER":
      return updateActiveSession(state, (session) => {
        const previous = session.timers.find((timer) => timer.id === action.timer.id);
        if (!previous) return session;
        const updated = updateTimer(session, action.timer.id, (timer) => {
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
        if (updated === session) return session;
        return pruneTimerGroups(updated, [
          timerGroupId(previous),
          timerGroupId(action.timer),
        ]);
      });

    case "START_TIMER":
      return updateActiveSession(state, (session) =>
        updateTimer(session, action.id, (timer) => {
          if (timer.type === "incremental") return timer;
          if (timer.status !== "idle" && timer.status !== "paused") return timer;
          return { ...timer, status: "running", endsAt: action.now + timer.remainingMs };
        }),
      );

    case "PAUSE_TIMER":
      return updateActiveSession(state, (session) =>
        updateTimer(session, action.id, (timer) => {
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
        }),
      );

    case "RESET_TIMER":
      return updateActiveSession(state, (session) =>
        updateTimer(session, action.id, (timer) =>
          timer.type === "incremental"
            ? { ...timer, value: timer.initialValue }
            : {
                ...timer,
                status: "idle",
                remainingMs: timer.durationMs,
                endsAt: undefined,
              },
        ),
      );

    case "ADJUST_TIMER":
      return updateActiveSession(state, (session) =>
        updateTimer(session, action.id, (timer) => {
          if (timer.type === "incremental") return timer;
          if (timer.status === "finished") return timer;
          const currentRemaining =
            timer.status === "running" && timer.endsAt !== undefined
              ? Math.max(0, timer.endsAt - action.now)
              : Math.max(0, timer.remainingMs);
          const remaining = Math.min(
            timer.durationMs,
            Math.max(0, currentRemaining + action.deltaMs),
          );
          if (remaining <= 0) {
            return { ...timer, remainingMs: 0, status: "finished", endsAt: undefined };
          }
          if (timer.status === "running") {
            return {
              ...timer,
              remainingMs: remaining,
              endsAt: action.now + remaining,
            };
          }
          return { ...timer, remainingMs: remaining, endsAt: undefined };
        }),
      );

    case "ADJUST_INCREMENTAL_TIMER":
      return updateActiveSession(state, (session) =>
        updateTimer(session, action.id, (timer) => {
          if (timer.type !== "incremental") return timer;
          const value = timer.value + action.delta;
          if (value < 0 || !Number.isSafeInteger(value)) return timer;
          return { ...timer, value };
        }),
      );

    case "ADJUST_TIMER_GROUP":
      return updateActiveSession(state, (session) => {
        if (!session.timerGroups.some((group) => group.id === action.groupId)) {
          return session;
        }
        let changed = false;
        const timers = session.timers.map((timer) => {
          if (timer.type !== "incremental" || timer.groupId !== action.groupId) return timer;
          const value = timer.value + action.delta;
          if (value < 0 || !Number.isSafeInteger(value)) return timer;
          changed = true;
          return { ...timer, value };
        });
        if (!changed) return session;
        return { ...session, timers };
      });

    case "TOGGLE_TIMER_MUTED":
      return updateActiveSession(state, (session) =>
        updateTimer(session, action.id, (timer) => ({ ...timer, muted: !timer.muted })),
      );

    case "TICK_TIMERS":
      return updateActiveSession(state, (session) => {
        let changed = false;
        const timers = session.timers.map((timer): Timer => {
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
        if (!changed) return session;
        return { ...session, timers };
      });

    case "REMOVE_TIMER":
      return updateActiveSession(state, (session) => {
        const removed = session.timers.find((timer) => timer.id === action.id);
        if (!removed) return session;
        const next = {
          ...session,
          timers: session.timers.filter((timer) => timer.id !== action.id),
        };
        return pruneTimerGroups(next, [timerGroupId(removed)]);
      });

    case "SET_PANEL_SIZE":
      return updateActiveSession(state, (session) => {
        if (!Number.isFinite(action.size)) return session;
        const size = Math.round(action.size);
        if (size <= 0 || session.panelSizes[action.panel] === size) return session;
        return {
          ...session,
          panelSizes: { ...session.panelSizes, [action.panel]: size },
        };
      });

    case "IMPORT_TABLES":
      return action.imports.reduce(applyTableImport, state);

    case "IMPORT_CREATURES":
      return action.imports.reduce(applyCreatureImport, state);

    default:
      return state;
  }
}
