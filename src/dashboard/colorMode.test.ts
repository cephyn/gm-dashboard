import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installMatchMedia } from "../test/matchMedia";
import { isColorMode, systemColorMode, useSystemColorMode, workspaceColorMode } from "./colorMode";
import { createWorkspace } from "./document";

describe("colorMode", () => {
  it("validates modes and resolves stored mode over the system mode", () => {
    expect(isColorMode("light")).toBe(true);
    expect(isColorMode("dark")).toBe(true);
    expect(isColorMode("sepia")).toBe(false);
    expect(isColorMode(undefined)).toBe(false);
    expect(workspaceColorMode(createWorkspace({ colorMode: "dark" }), "light")).toBe("dark");
    expect(workspaceColorMode(createWorkspace({ colorMode: "light" }), "dark")).toBe("light");
    expect(workspaceColorMode(createWorkspace(), "dark")).toBe("dark");
    expect(workspaceColorMode({ ...createWorkspace(), colorMode: "sepia" as never }, "light")).toBe(
      "light",
    );
  });

  it("updates the system mode hook and removes its listener on unmount", () => {
    const media = installMatchMedia(false);
    try {
      const { result, unmount } = renderHook(() => useSystemColorMode());
      expect(result.current).toBe("light");

      act(() => media.setDark(true));
      expect(result.current).toBe("dark");

      act(() => media.setDark(false));
      expect(result.current).toBe("light");

      unmount();
      expect(media.listenerCount()).toBe(0);
    } finally {
      media.restore();
    }
  });

  it("falls back to light when matchMedia is unavailable", () => {
    const media = installMatchMedia(false);
    media.restore();
    expect(systemColorMode()).toBe("light");
  });
});
