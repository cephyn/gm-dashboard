import { useEffect, useState } from "react";
import type { ColorMode, Workspace } from "./types";

const DARK_MODE_QUERY = "(prefers-color-scheme: dark)";

export function systemColorMode(): ColorMode {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia(DARK_MODE_QUERY).matches ? "dark" : "light";
}

export function isColorMode(value: unknown): value is ColorMode {
  return value === "light" || value === "dark";
}

export function workspaceColorMode(
  workspace: Workspace,
  systemMode: ColorMode,
): ColorMode {
  return isColorMode(workspace.colorMode) ? workspace.colorMode : systemMode;
}

export function useSystemColorMode(): ColorMode {
  const [mode, setMode] = useState<ColorMode>(systemColorMode);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia(DARK_MODE_QUERY);
    const update = () => setMode(media.matches ? "dark" : "light");
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return mode;
}
