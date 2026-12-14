import type { PanelSizeKey } from "./types";

export const DEFAULT_PANEL_SIZES = {
  sidebarWidth: 240,
  rightWidth: 300,
} as const;

const PANEL_MIN_SIZES: Record<PanelSizeKey, number> = {
  sidebarWidth: 160,
  topHeight: 80,
  rightWidth: 180,
  drawerHeight: 80,
};

const PANEL_MAX_SIZES: Record<PanelSizeKey, number> = {
  sidebarWidth: 520,
  topHeight: 600,
  rightWidth: 560,
  drawerHeight: 600,
};

const WIDTH_FRACTION: Partial<Record<PanelSizeKey, number>> = {
  sidebarWidth: 0.4,
  rightWidth: 0.55,
};

const HEIGHT_FRACTION = 0.4;

export function panelSizeBounds(
  panel: PanelSizeKey,
  containerSize: number,
): { min: number; max: number } {
  const min = PANEL_MIN_SIZES[panel];
  const fraction =
    panel === "sidebarWidth" || panel === "rightWidth"
      ? (WIDTH_FRACTION[panel] ?? 1)
      : HEIGHT_FRACTION;
  const limit =
    containerSize > 0
      ? Math.min(PANEL_MAX_SIZES[panel], Math.floor(containerSize * fraction))
      : PANEL_MAX_SIZES[panel];
  return { min, max: Math.max(min, limit) };
}
