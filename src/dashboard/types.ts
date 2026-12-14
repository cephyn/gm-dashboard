export type RandomTableEntry = {
  id: string;
  text: string;
  weight: number;
};

export type RandomTable = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  entries: RandomTableEntry[];
};

export type CreatureField = {
  id: string;
  label: string;
  value: string;
};

export type Creature = {
  id: string;
  name: string;
  system?: string;
  tags: string[];
  maxHp?: number;
  fields: CreatureField[];
  notes: string;
};

export type TimerStatus = "idle" | "running" | "paused" | "finished";

export type Timer = {
  id: string;
  name: string;
  durationMs: number;
  remainingMs: number;
  status: TimerStatus;
  endsAt?: number;
  muted: boolean;
};

export type HealthTracker = {
  id: string;
  name: string;
  poolLabel: string;
  current: number;
  max: number;
  step: number;
  note: string;
  creatureId?: string;
};

export type RollResult = {
  entryId: string;
  text: string;
  rolledAt: number;
};

export type SessionState = {
  timers: Timer[];
  activeTableIds: string[];
  tableResults: Record<string, RollResult>;
  trackers: HealthTracker[];
  openCreatureIds: string[];
  activeCreatureTabId: string | null;
  statBlockDrawerExpanded: boolean;
};

export type LibraryState = {
  tables: RandomTable[];
  creatures: Creature[];
};

export type AppDocument = {
  schemaVersion: 1;
  library: LibraryState;
  session: SessionState;
};
