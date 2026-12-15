import { describe, expect, it } from "vitest";
import { createWorkspace } from "./document";
import { DEFAULT_THEME, isWorkspaceTheme, THEME_OPTIONS, workspaceTheme } from "./themes";

describe("themes", () => {
  it("lists the four built-in themes in order", () => {
    expect(THEME_OPTIONS).toEqual([
      { id: "default", label: "Default" },
      { id: "fantasy", label: "Fantasy" },
      { id: "sci-fi", label: "Sci-fi" },
      { id: "modern", label: "Modern" },
    ]);
  });

  it("validates theme ids and resolves missing or unknown values to default", () => {
    expect(isWorkspaceTheme("fantasy")).toBe(true);
    expect(isWorkspaceTheme("horror")).toBe(false);
    expect(isWorkspaceTheme(undefined)).toBe(false);
    expect(DEFAULT_THEME).toBe("default");
    expect(workspaceTheme(createWorkspace())).toBe("default");
    expect(workspaceTheme(createWorkspace({ theme: "sci-fi" }))).toBe("sci-fi");
    expect(workspaceTheme({ ...createWorkspace(), theme: "horror" as never })).toBe(
      "default",
    );
  });
});
