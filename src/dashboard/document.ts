import type {
  AppDocument,
  Creature,
  HealthTracker,
  RandomTable,
  Timer,
} from "./types";

export const SCHEMA_VERSION = 1 as const;

export function createId(): string {
  return crypto.randomUUID();
}

export function createEmptyDocument(): AppDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    library: { tables: [], creatures: [] },
    session: {
      timers: [],
      activeTableIds: [],
      tableResults: {},
      trackers: [],
      openCreatureIds: [],
      activeCreatureTabId: null,
      statBlockDrawerExpanded: false,
    },
  };
}

export function createRandomTable(overrides?: Partial<RandomTable>): RandomTable {
  return {
    id: createId(),
    name: "New Table",
    description: "",
    tags: [],
    entries: [{ id: createId(), text: "Result", weight: 1 }],
    ...overrides,
  };
}

export function createCreature(overrides?: Partial<Creature>): Creature {
  return {
    id: createId(),
    name: "New Creature",
    tags: [],
    fields: [],
    notes: "",
    ...overrides,
  };
}

export function createTimer(overrides?: Partial<Timer>): Timer {
  const durationMs = overrides?.durationMs ?? 60_000;
  return {
    id: createId(),
    name: "Timer",
    durationMs,
    remainingMs: overrides?.remainingMs ?? durationMs,
    status: "idle",
    muted: false,
    ...overrides,
  };
}

export function createTracker(overrides?: Partial<HealthTracker>): HealthTracker {
  const max = overrides?.max ?? 0;
  return {
    id: createId(),
    name: "Tracker",
    poolLabel: "HP",
    max,
    current: overrides?.current ?? max,
    step: 1,
    note: "",
    ...overrides,
  };
}

export function createTrackerFromCreature(
  creature: Creature,
  overrides?: Partial<HealthTracker>,
): HealthTracker {
  const hp = creature.maxHp ?? 0;
  return createTracker({
    name: creature.name,
    current: hp,
    max: hp,
    creatureId: creature.id,
    ...overrides,
  });
}
