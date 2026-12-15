import type { Workspace, WorkspaceTheme } from "./types";

export const DEFAULT_THEME: WorkspaceTheme = "default";

export const THEME_OPTIONS: ReadonlyArray<{
  id: WorkspaceTheme;
  label: string;
}> = [
  { id: "default", label: "Default" },
  { id: "fantasy", label: "Fantasy" },
  { id: "sci-fi", label: "Sci-fi" },
  { id: "modern", label: "Modern" },
];

export function isWorkspaceTheme(value: unknown): value is WorkspaceTheme {
  return (
    typeof value === "string" &&
    THEME_OPTIONS.some((option) => option.id === value)
  );
}

export function workspaceTheme(workspace: Workspace): WorkspaceTheme {
  return isWorkspaceTheme(workspace.theme) ? workspace.theme : DEFAULT_THEME;
}
