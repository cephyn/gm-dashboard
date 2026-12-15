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
  library?: string;
  system?: string;
  tags: string[];
  maxHp?: number;
  fields: CreatureField[];
  notes: string;
};

export type TimerStatus = "idle" | "running" | "paused" | "finished";

type TimerBase = {
  id: string;
  name: string;
  durationMs: number;
  remainingMs: number;
  status: TimerStatus;
  endsAt?: number;
  muted: boolean;
};

export type ClockTimer = TimerBase & { type?: "clock" };
export type IncrementalTimer = TimerBase & {
  type: "incremental";
  initialValue: number;
  value: number;
  groupId?: string;
};
export type Timer = ClockTimer | IncrementalTimer;

export type TimerGroup = {
  id: string;
  name: string;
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

export type PanelSizes = {
  sidebarWidth?: number;
  topHeight?: number;
  rightWidth?: number;
  drawerHeight?: number;
};

export type PanelSizeKey = keyof PanelSizes;

export type SessionState = {
  timers: Timer[];
  timerGroups: TimerGroup[];
  panelSizes: PanelSizes;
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

export type WorkspaceTheme = "default" | "fantasy" | "sci-fi" | "modern";

export type ColorMode = "light" | "dark";

export type Workspace = {
  id: string;
  name: string;
  theme?: WorkspaceTheme;
  colorMode?: ColorMode;
  session: SessionState;
};

export type AppDocument = {
  schemaVersion: 2;
  library: LibraryState;
  workspaces: Workspace[];
  activeWorkspaceId: string;
};
