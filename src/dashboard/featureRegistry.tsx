import type { ComponentType } from "react";
import { CreatureDrawer } from "../features/creatures/CreatureDrawer";
import { CreatureSidebarPanel } from "../features/creatures/CreatureSidebarPanel";
import { searchCreatures } from "../features/creatures/search";
import { HealthPanel } from "../features/health/HealthPanel";
import { HealthSidebarPanel } from "../features/health/HealthSidebarPanel";
import { searchTrackers } from "../features/health/search";
import { TableSidebarPanel } from "../features/tables/TableSidebarPanel";
import { TableTiles } from "../features/tables/TableTiles";
import { searchTables } from "../features/tables/search";
import { TimerSidebarPanel } from "../features/timers/TimerSidebarPanel";
import { TimerStrip } from "../features/timers/TimerStrip";
import { searchTimers } from "../features/timers/search";
import type { SearchQuery, SearchResult } from "./search";
import type { AppDocument } from "./types";

export type FeatureId = "timers" | "health" | "tables" | "creatures";
export type ZoneId = "top" | "main" | "right" | "drawer";

export type FeatureDefinition = {
  id: FeatureId;
  label: string;
  description: string;
  zone: ZoneId;
  search: (document: AppDocument, query: SearchQuery) => SearchResult[];
  SidebarPanel: ComponentType<{ onClose: () => void }>;
  ZonePanel: ComponentType;
};

export const FEATURE_REGISTRY: readonly FeatureDefinition[] = [
  {
    id: "timers",
    label: "Timer",
    description: "Countdown timers for rounds and effects.",
    zone: "top",
    search: searchTimers,
    SidebarPanel: TimerSidebarPanel,
    ZonePanel: TimerStrip,
  },
  {
    id: "health",
    label: "Health Tracker",
    description: "Track HP and other resource pools.",
    zone: "right",
    search: searchTrackers,
    SidebarPanel: HealthSidebarPanel,
    ZonePanel: HealthPanel,
  },
  {
    id: "tables",
    label: "Random Table",
    description: "Roll weighted random tables.",
    zone: "main",
    search: searchTables,
    SidebarPanel: TableSidebarPanel,
    ZonePanel: TableTiles,
  },
  {
    id: "creatures",
    label: "Creature",
    description: "Open creature stat blocks in tabs.",
    zone: "drawer",
    search: searchCreatures,
    SidebarPanel: CreatureSidebarPanel,
    ZonePanel: CreatureDrawer,
  },
];

export function getFeature(id: FeatureId): FeatureDefinition {
  const feature = FEATURE_REGISTRY.find((candidate) => candidate.id === id);
  if (feature === undefined) {
    throw new Error(`Unknown feature: ${String(id)}`);
  }
  return feature;
}
