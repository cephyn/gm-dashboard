# Per-Workspace Light/Dark Pill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a sun/moon slider pill that switches each workspace between light and dark mode, with system mode as the default until clicked.

**Architecture:** `Workspace.colorMode` stores an optional `"light" | "dark"` choice in schema v2. A shared `useSystemColorMode` hook and `workspaceColorMode` helper resolve the effective mode for both the shell and the pill. `DashboardShell` puts `data-color-mode` on `.shell`, CSS dark token blocks switch from media queries to `[data-color-mode="dark"]` selectors, and `WorkspaceBar` renders the pill beside the Theme select.

**Tech Stack:** Tauri v2, React 19, TypeScript, Vite, Vitest, React Testing Library, Rust with Serde, `lucide-react`.

**Spec:** docs/superpowers/specs/2026-12-15-light-dark-toggle-design.md

## Global Constraints

- Keep `SCHEMA_VERSION = 2` in TypeScript and Rust. `Workspace.colorMode?: ColorMode` is optional.
- `ColorMode` is `"light" | "dark"`. A missing or unknown value resolves through `workspaceColorMode(workspace, systemMode)`.
- `systemColorMode()` returns `"light"` when `window.matchMedia` is unavailable.
- Rust `WorkspaceColorMode` serializes as `"light"` and `"dark"`. `Workspace.color_mode` is `Option<WorkspaceColorMode>` with `#[serde(default, skip_serializing_if = "Option::is_none")]`. Invalid values use the existing backup-and-error path. v1 migration sets `None`.
- **Save as…** copies `colorMode`. **New blank** and new documents omit it.
- Apply the mode with `data-color-mode` on `.shell`, not on `documentElement`.
- Set `color-scheme: light` or `color-scheme: dark` on `.shell`.
- Keep every existing token value, font stack, radius, shadow, and surface detail rule unchanged. Only change how dark blocks are selected.
- Pill is a native `<button type="button">` with `role="switch"`, `aria-checked={colorMode === "dark"}`, `aria-label="Dark mode"`, and a dynamic `title`: `"Switch to light mode"` when dark, `"Switch to dark mode"` when light.
- Use `Sun` and `Moon` from `lucide-react`, both 14px and `aria-hidden="true"`. No new dependencies.
- Do not commit the untracked `.superpowers/` directory.
- Commit trailer: `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`.

## Review Focus

- A workspace with no stored `colorMode` follows the live system setting; the shell and pill update together, while a stored mode ignores later system changes.
- An unknown mode in workspace state falls back to the system mode in the UI, while Rust rejects an unknown stored value through the backup path.
- Clicking the pill changes only the active workspace; switching workspaces updates both the shell and the pill without touching themes or session data.
- `window.matchMedia` missing still renders and toggles, and the system-mode listener is removed on unmount.
- Save as copies the mode; New blank omits it; existing v2 files without `colorMode` load unchanged.

---

### Task 1: Color mode model, helpers, and system hook

**Files:**
- Modify: `src/dashboard/types.ts`
- Create: `src/dashboard/colorMode.ts`
- Create: `src/dashboard/colorMode.test.ts`
- Create: `src/test/matchMedia.ts`
- Modify: `src/dashboard/document.ts`
- Modify: `src/dashboard/document.test.ts`

**Interfaces:**
- Consumes: existing `Workspace` and `createWorkspace`.
- Produces:
  - `export type ColorMode = "light" | "dark";`
  - `Workspace.colorMode?: ColorMode`
  - `systemColorMode(): ColorMode`
  - `isColorMode(value: unknown): value is ColorMode`
  - `workspaceColorMode(workspace: Workspace, systemMode: ColorMode): ColorMode`
  - `useSystemColorMode(): ColorMode`
  - `createWorkspace(overrides?: { id?: string; name?: string; theme?: WorkspaceTheme; colorMode?: ColorMode; session?: SessionState }): Workspace`
  - Test helper in `src/test/matchMedia.ts`: `installMatchMedia(initialMatches: boolean): { setDark(matches: boolean): void; listenerCount(): number; restore(): void }`.

- [ ] **Step 1: Write the failing tests and test helper**

Create `src/test/matchMedia.ts`:

```ts
type Listener = (event: MediaQueryListEvent) => void;

export function installMatchMedia(initialMatches: boolean) {
  const original = Object.getOwnPropertyDescriptor(window, "matchMedia");
  let matches = initialMatches;
  const listeners = new Set<Listener>();
  const mediaQueryList = {
    get matches() {
      return matches;
    },
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addEventListener: (_type: string, listener: Listener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: Listener) => {
      listeners.delete(listener);
    },
    addListener: (listener: Listener) => {
      listeners.add(listener);
    },
    removeListener: (listener: Listener) => {
      listeners.delete(listener);
    },
    dispatchEvent: () => true,
  } as unknown as MediaQueryList;

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: () => mediaQueryList,
  });

  return {
    setDark(next: boolean) {
      matches = next;
      for (const listener of [...listeners]) {
        listener({ matches, media: mediaQueryList.media } as MediaQueryListEvent);
      }
    },
    listenerCount: () => listeners.size,
    restore() {
      if (original === undefined) {
        delete (window as Partial<Window>).matchMedia;
      } else {
        Object.defineProperty(window, "matchMedia", original);
      }
    },
  };
}
```

Create `src/dashboard/colorMode.test.ts`:

```ts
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
```

Add to `src/dashboard/document.test.ts`:

```ts
it("stores an optional workspace color mode only when provided", () => {
  const plain = createWorkspace({ id: "ws-plain-mode", name: "Plain" });
  expect("colorMode" in plain).toBe(false);
  const dark = createWorkspace({ id: "ws-dark-mode", name: "Dark", colorMode: "dark" });
  expect(dark.colorMode).toBe("dark");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/dashboard/colorMode.test.ts src/dashboard/document.test.ts`
Expected: FAIL because `colorMode.ts` and the `colorMode` override do not exist.

- [ ] **Step 3: Implement the model, helpers, hook, and factory**

In `src/dashboard/types.ts`:
- Add `export type ColorMode = "light" | "dark";`
- Add `colorMode?: ColorMode;` to `Workspace`.

Create `src/dashboard/colorMode.ts`:
- Define `DARK_MODE_QUERY = "(prefers-color-scheme: dark)"`.
- `systemColorMode()` returns `"light"` when `window` or `window.matchMedia` is unavailable. Otherwise return `"dark"` when `window.matchMedia(DARK_MODE_QUERY).matches` is true.
- `isColorMode(value)` returns true only for `"light"` and `"dark"`.
- `workspaceColorMode(workspace, systemMode)` returns the stored mode when `isColorMode` passes, else `systemMode`.
- `useSystemColorMode()` uses `useState<ColorMode>(systemColorMode)`. In a `useEffect`, return early when `window.matchMedia` is unavailable. Create the media query, call `setMode(media.matches ? "dark" : "light")`, subscribe with `media.addEventListener("change", update)`, and remove it in cleanup. Return `mode`.

In `src/dashboard/document.ts`:
- Import `ColorMode`.
- Add `colorMode?: ColorMode` to the `createWorkspace` overrides.
- Return the `colorMode` property only when `overrides?.colorMode !== undefined`, using the same conditional spread pattern as `theme`.

- [ ] **Step 4: Run the tests and build to verify they pass**

Run: `npx vitest run src/dashboard/colorMode.test.ts src/dashboard/document.test.ts`
Expected: PASS.

Run: `npm run build`
Expected: PASS with no TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/dashboard/types.ts src/dashboard/colorMode.ts src/dashboard/colorMode.test.ts src/test/matchMedia.ts src/dashboard/document.ts src/dashboard/document.test.ts
git commit -m "feat: add workspace color mode model" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 2: Reducer color mode action and Save-as copy

**Files:**
- Modify: `src/dashboard/reducer.ts`
- Modify: `src/dashboard/reducer.test.ts`

**Interfaces:**
- Consumes: `ColorMode`, `isColorMode`, and `createWorkspace({ colorMode })` from Task 1.
- Produces: `DashboardAction` variant `{ type: "SET_WORKSPACE_COLOR_MODE"; id: string; mode: ColorMode }`.

- [ ] **Step 1: Write the failing reducer tests**

Add to `describe("workspaces", ...)` in `src/dashboard/reducer.test.ts`:

```ts
it("sets one workspace color mode and ignores no-op or invalid updates", () => {
  const state = makeState();
  const firstId = state.activeWorkspaceId;
  const second = createWorkspace({ id: "ws-2", name: "Night", colorMode: "dark" });
  const seeded: AppDocument = {
    ...state,
    workspaces: [...state.workspaces, second],
    activeWorkspaceId: second.id,
  };

  const updated = dashboardReducer(seeded, {
    type: "SET_WORKSPACE_COLOR_MODE",
    id: firstId,
    mode: "light",
  });
  expect(updated.workspaces.find((workspace) => workspace.id === firstId)?.colorMode).toBe(
    "light",
  );
  expect(updated.workspaces.find((workspace) => workspace.id === "ws-2")?.colorMode).toBe(
    "dark",
  );
  expect(updated.activeWorkspaceId).toBe(second.id);

  expect(
    dashboardReducer(updated, {
      type: "SET_WORKSPACE_COLOR_MODE",
      id: firstId,
      mode: "light",
    }),
  ).toBe(updated);
  expect(
    dashboardReducer(updated, {
      type: "SET_WORKSPACE_COLOR_MODE",
      id: "missing",
      mode: "dark",
    }),
  ).toBe(updated);
  expect(
    dashboardReducer(updated, {
      type: "SET_WORKSPACE_COLOR_MODE",
      id: firstId,
      mode: "sepia" as never,
    }),
  ).toBe(updated);
});

it("copies the color mode on Save as and starts New blank without one", () => {
  const state = makeState();
  const sourceId = state.activeWorkspaceId;
  const dark = dashboardReducer(state, {
    type: "SET_WORKSPACE_COLOR_MODE",
    id: sourceId,
    mode: "dark",
  });

  const saved = dashboardReducer(dark, {
    type: "SAVE_WORKSPACE_AS",
    id: "ws-2",
    name: "Night prep",
  });
  expect(saved.workspaces.find((workspace) => workspace.id === "ws-2")?.colorMode).toBe("dark");

  const blank = dashboardReducer(saved, {
    type: "CREATE_WORKSPACE",
    id: "ws-3",
    name: "Blank",
  });
  expect(
    blank.workspaces.find((workspace) => workspace.id === "ws-3")?.colorMode,
  ).toBeUndefined();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/dashboard/reducer.test.ts`
Expected: FAIL because `SET_WORKSPACE_COLOR_MODE` is not in the action union.

- [ ] **Step 3: Implement the action and Save-as color mode copy**

In `src/dashboard/reducer.ts`:
- Import `ColorMode` from `./types` and `isColorMode` from `./colorMode`.
- Add `| { type: "SET_WORKSPACE_COLOR_MODE"; id: string; mode: ColorMode }` to `DashboardAction`.
- In `SAVE_WORKSPACE_AS`, pass `colorMode: source.colorMode` to `createWorkspace`.
- Add this case after `SET_WORKSPACE_THEME`:

```ts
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
```

- [ ] **Step 4: Run the tests and build to verify they pass**

Run: `npx vitest run src/dashboard/reducer.test.ts`
Expected: PASS.

Run: `npm run build`
Expected: PASS with no TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/dashboard/reducer.ts src/dashboard/reducer.test.ts
git commit -m "feat: persist workspace color mode changes" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 3: Rust storage color mode field

**Files:**
- Modify: `src-tauri/src/storage.rs`

**Interfaces:**
- Consumes: existing `Workspace` Rust struct, v1 migration, and storage tests.
- Produces: `pub enum WorkspaceColorMode` with variants `Light`, `Dark`, and `Workspace.color_mode: Option<WorkspaceColorMode>`.

- [ ] **Step 1: Write the failing Rust tests**

Add to `mod tests` in `src-tauri/src/storage.rs`:

```rust
#[test]
fn workspace_color_mode_round_trips_and_is_omitted_when_none() {
    let mut doc = sample_document();
    doc.workspaces[0].color_mode = Some(WorkspaceColorMode::Dark);
    let value = serde_json::to_value(&doc).unwrap();
    assert_eq!(value["workspaces"][0]["colorMode"], "dark");
    let round_trip: AppDocument = serde_json::from_value(value).unwrap();
    assert_eq!(
        round_trip.workspaces[0].color_mode,
        Some(WorkspaceColorMode::Dark)
    );

    doc.workspaces[0].color_mode = None;
    let value = serde_json::to_value(&doc).unwrap();
    assert!(value["workspaces"][0].get("colorMode").is_none());
    let round_trip: AppDocument = serde_json::from_value(value).unwrap();
    assert_eq!(round_trip.workspaces[0].color_mode, None);
}

#[test]
fn workspace_color_mode_deserializes_all_known_values() {
    for (label, mode) in [
        ("light", WorkspaceColorMode::Light),
        ("dark", WorkspaceColorMode::Dark),
    ] {
        let mut value = serde_json::to_value(sample_document()).unwrap();
        value["workspaces"][0]["colorMode"] = serde_json::json!(label);
        let doc: AppDocument = serde_json::from_value(value).unwrap();
        assert_eq!(doc.workspaces[0].color_mode, Some(mode));
    }
}

#[test]
fn invalid_workspace_color_mode_is_backed_up_and_errors() {
    let dir = test_dir("invalid-color-mode");
    let path = dir.join("app-data.json");
    let mut value = serde_json::to_value(sample_document()).unwrap();
    value["workspaces"][0]["colorMode"] = serde_json::json!("sepia");
    std::fs::write(&path, serde_json::to_vec(&value).unwrap()).unwrap();
    let outcome = load_from_path(&path);
    assert!(matches!(outcome, LoadOutcome::Error { .. }));
    assert!(!path.exists());
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
}
```

In `omitted_optional_fields_deserialize_as_none`, add:

```rust
assert_eq!(document.workspaces[0].color_mode, None);
```

In `v1_document_migrates_to_default_workspace`, add:

```rust
assert_eq!(document.workspaces[0].color_mode, None);
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: FAIL to compile because `WorkspaceColorMode` and `Workspace.color_mode` do not exist.

- [ ] **Step 3: Implement the Rust color mode field**

In `src-tauri/src/storage.rs`:
- Add the enum next to `WorkspaceTheme`:

```rust
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub enum WorkspaceColorMode {
    #[serde(rename = "light")]
    Light,
    #[serde(rename = "dark")]
    Dark,
}
```

- Add to `Workspace` after `theme`:

```rust
#[serde(default, skip_serializing_if = "Option::is_none")]
pub color_mode: Option<WorkspaceColorMode>,
```

- Add `color_mode: None` to the `Workspace` literals in `migrate_v1` and `sample_document`.

- [ ] **Step 4: Run the Rust tests to verify they pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/storage.rs
git commit -m "feat: store workspace color mode in app data" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 4: Sun/moon slider pill in WorkspaceBar

**Files:**
- Modify: `src/dashboard/WorkspaceBar.tsx`
- Modify: `src/dashboard/WorkspaceBar.test.tsx`
- Modify: `src/App.css`

**Interfaces:**
- Consumes: `useSystemColorMode`, `workspaceColorMode`, and `SET_WORKSPACE_COLOR_MODE`.
- Produces: a `<button role="switch" aria-label="Dark mode">` beside the Theme select in `.workspace-bar__theme-controls`.

- [ ] **Step 1: Write the failing WorkspaceBar tests**

Add `import { installMatchMedia } from "../test/matchMedia";` and these tests inside `describe("WorkspaceBar", ...)` in `src/dashboard/WorkspaceBar.test.tsx`:

```ts
it("renders a dark mode switch and toggles the active workspace mode", async () => {
  const document = documentWithSharedTable();
  const first = activeWorkspace(document);
  first.colorMode = "dark";
  const second = createWorkspace({ id: "workspace-2", name: "Combat" });
  document.workspaces.push(second);
  const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
  await waitForLoad();

  const modeSwitch = screen.getByRole("switch", { name: "Dark mode" });
  expect(modeSwitch).toHaveAttribute("aria-checked", "true");
  expect(modeSwitch).toHaveAttribute("title", "Switch to light mode");
  expect(modeSwitch.querySelectorAll("svg")).toHaveLength(2);
  expect(screen.getByRole("combobox", { name: "Theme" }).parentElement).toContainElement(
    modeSwitch,
  );

  fireEvent.click(modeSwitch);
  expect(activeWorkspace(readDocument()).colorMode).toBe("light");
  expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute(
    "title",
    "Switch to dark mode",
  );

  fireEvent.change(screen.getByRole("combobox", { name: "Theme" }), {
    target: { value: "fantasy" },
  });
  expect(activeWorkspace(readDocument()).colorMode).toBe("light");

  fireEvent.change(screen.getByRole("combobox", { name: "Workspace" }), {
    target: { value: second.id },
  });
  expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute(
    "aria-checked",
    "false",
  );

  fireEvent.click(screen.getByRole("switch", { name: "Dark mode" }));
  expect(activeWorkspace(readDocument()).colorMode).toBe("dark");
});

it("starts from system dark mode and stores an explicit light choice", async () => {
  const media = installMatchMedia(true);
  try {
    const document = documentWithSharedTable();
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    const modeSwitch = screen.getByRole("switch", { name: "Dark mode" });
    expect(modeSwitch).toHaveAttribute("aria-checked", "true");

    fireEvent.click(modeSwitch);
    expect(activeWorkspace(readDocument()).colorMode).toBe("light");
    expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  } finally {
    media.restore();
  }
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/dashboard/WorkspaceBar.test.tsx`
Expected: FAIL because no switch with the name `Dark mode` exists.

- [ ] **Step 3: Implement the pill and its styles**

In `src/dashboard/WorkspaceBar.tsx`:
- Import `Moon` and `Sun` from `lucide-react`.
- Import `useSystemColorMode` and `workspaceColorMode` from `./colorMode`.
- Compute `const active = activeWorkspace(document);`, `const theme = workspaceTheme(active);`, `const systemMode = useSystemColorMode();`, and `const colorMode = workspaceColorMode(active, systemMode);`.
- Wrap the existing Theme `<select>` and a new `<button>` in `<div className="workspace-bar__theme-controls">`, keeping the Theme label above the row.
- Render the button with `type="button"`, `role="switch"`, `aria-checked={colorMode === "dark"}`, `aria-label="Dark mode"`, the dynamic title from the global constraints, and `className="mode-switch"`.
- On click, dispatch `SET_WORKSPACE_COLOR_MODE` with `id: document.activeWorkspaceId` and `mode: colorMode === "dark" ? "light" : "dark"`.
- Render `Sun` with `size={14}`, `aria-hidden="true"`, and `className="mode-switch__icon mode-switch__icon--sun"`; then `<span className="mode-switch__thumb" aria-hidden="true" />`; then `Moon` with `size={14}`, `aria-hidden="true"`, and `className="mode-switch__icon mode-switch__icon--moon"`.

In `src/App.css`, add after the workspace-bar styles:

```css
.workspace-bar__theme-controls {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.workspace-bar__theme-controls select {
  flex: 1 1 auto;
  min-width: 0;
  width: auto;
}

.mode-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  flex: 0 0 auto;
  width: 3.5rem;
  height: 2.25rem;
  padding: 0 0.4rem;
  border: 1px solid var(--border);
  border-radius: 999px;
  background-color: var(--surface-alt);
  color: var(--muted);
  line-height: 0;
}

.mode-switch svg {
  position: relative;
  z-index: 1;
  pointer-events: none;
}

.mode-switch__thumb {
  position: absolute;
  top: 50%;
  left: 0.2rem;
  width: 1.55rem;
  height: 1.55rem;
  border-radius: 50%;
  background-color: var(--accent);
  transform: translateY(-50%);
  transition: transform 140ms ease;
  pointer-events: none;
}

.mode-switch[aria-checked="true"] .mode-switch__thumb {
  transform: translate(1.55rem, -50%);
}

.mode-switch__icon--sun {
  color: var(--accent-text);
}

.mode-switch__icon--moon,
.mode-switch[aria-checked="true"] .mode-switch__icon--sun {
  color: var(--muted);
}

.mode-switch[aria-checked="true"] .mode-switch__icon--moon {
  color: var(--accent-text);
}

@media (prefers-reduced-motion: reduce) {
  .mode-switch__thumb {
    transition: none;
  }
}
```

- [ ] **Step 4: Run the tests and build to verify they pass**

Run: `npx vitest run src/dashboard/WorkspaceBar.test.tsx`
Expected: PASS.

Run: `npm run build`
Expected: PASS with no TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/dashboard/WorkspaceBar.tsx src/dashboard/WorkspaceBar.test.tsx src/App.css
git commit -m "feat: add workspace light and dark pill" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 5: Apply data-color-mode on the shell and convert dark CSS blocks

**Files:**
- Modify: `src/dashboard/DashboardShell.tsx`
- Modify: `src/dashboard/DashboardShell.test.tsx`
- Modify: `src/App.css`

**Interfaces:**
- Consumes: `useSystemColorMode` and `workspaceColorMode` from Task 1; the pill from Task 4.
- Produces: `.shell` renders `data-color-mode={workspaceColorMode(activeWorkspace(document), useSystemColorMode())}`; CSS dark blocks use `[data-color-mode="dark"]`.

- [ ] **Step 1: Write the failing DashboardShell tests**

Add `import { installMatchMedia } from "../test/matchMedia";` and these tests inside `describe("DashboardShell", ...)` in `src/dashboard/DashboardShell.test.tsx`:

```ts
it("applies workspace color mode and updates it on pill and workspace changes", async () => {
  const initial = createEmptyDocument();
  const firstId = activeWorkspace(initial).id;
  activeWorkspace(initial).colorMode = "dark";
  const second = createWorkspace({ id: "ws-2", name: "Day", colorMode: "light" });
  initial.workspaces.push(second);
  const { readDocument } = renderWithDashboard(<DashboardShell />, initial);
  await screen.findByLabelText(SEARCH_LABEL);

  const shell = document.querySelector<HTMLElement>(".shell") as HTMLElement;
  expect(shell).toHaveAttribute("data-color-mode", "dark");

  fireEvent.click(screen.getByRole("switch", { name: "Dark mode" }));
  expect(shell).toHaveAttribute("data-color-mode", "light");
  expect(activeWorkspace(readDocument()).colorMode).toBe("light");

  fireEvent.change(screen.getByRole("combobox", { name: "Workspace" }), {
    target: { value: second.id },
  });
  expect(shell).toHaveAttribute("data-color-mode", "light");

  fireEvent.click(screen.getByRole("switch", { name: "Dark mode" }));
  expect(shell).toHaveAttribute("data-color-mode", "dark");
  expect(activeWorkspace(readDocument()).colorMode).toBe("dark");

  fireEvent.change(screen.getByRole("combobox", { name: "Theme" }), {
    target: { value: "fantasy" },
  });
  expect(shell).toHaveAttribute("data-color-mode", "dark");

  fireEvent.change(screen.getByRole("combobox", { name: "Workspace" }), {
    target: { value: firstId },
  });
  expect(shell).toHaveAttribute("data-color-mode", "light");
});

it("follows the system mode for a workspace without a stored mode", async () => {
  const media = installMatchMedia(true);
  try {
    const { readDocument } = renderWithDashboard(<DashboardShell />, createEmptyDocument());
    await screen.findByLabelText(SEARCH_LABEL);
    const shell = document.querySelector<HTMLElement>(".shell") as HTMLElement;
    const modeSwitch = screen.getByRole("switch", { name: "Dark mode" });
    expect(shell).toHaveAttribute("data-color-mode", "dark");
    expect(modeSwitch).toHaveAttribute("aria-checked", "true");

    act(() => media.setDark(false));
    expect(shell).toHaveAttribute("data-color-mode", "light");
    expect(modeSwitch).toHaveAttribute("aria-checked", "false");

    act(() => media.setDark(true));
    expect(shell).toHaveAttribute("data-color-mode", "dark");
    expect(modeSwitch).toHaveAttribute("aria-checked", "true");

    fireEvent.click(modeSwitch);
    expect(shell).toHaveAttribute("data-color-mode", "light");
    expect(modeSwitch).toHaveAttribute("aria-checked", "false");
    expect(activeWorkspace(readDocument()).colorMode).toBe("light");

    act(() => media.setDark(false));
    act(() => media.setDark(true));
    expect(shell).toHaveAttribute("data-color-mode", "light");
    expect(modeSwitch).toHaveAttribute("aria-checked", "false");
  } finally {
    media.restore();
  }
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/dashboard/DashboardShell.test.tsx`
Expected: FAIL because `.shell` has no `data-color-mode` attribute.

- [ ] **Step 3: Set `data-color-mode` on the shell**

In `src/dashboard/DashboardShell.tsx`:
- Import `useSystemColorMode` and `workspaceColorMode` from `./colorMode`.
- Before the `if (!loaded)` return, compute `const systemColorMode = useSystemColorMode();`, `const workspace = activeWorkspace(document);`, `const theme = workspaceTheme(workspace);`, and `const colorMode = workspaceColorMode(workspace, systemColorMode);`. Keep all hooks above the early return.
- Add `data-color-mode={colorMode}` to the `.shell` element next to `data-theme`.

- [ ] **Step 4: Convert the CSS dark blocks**

In `src/App.css`:
- Remove the `@media (prefers-color-scheme: dark) { :root { ... } }` block near the top. Keep the `:root` light token block unchanged.
- In the `/* Workspace themes */` section, place these rules in this order:
  1. `.shell[data-color-mode="light"] { color-scheme: light; }`
  2. `.shell[data-color-mode="dark"]` with `color-scheme: dark;` plus the dark token values copied verbatim from the removed `:root` media block.
  3. Keep the existing `.shell[data-theme="fantasy"]`, `.shell[data-theme="sci-fi"]`, and `.shell[data-theme="modern"]` light blocks unchanged.
  4. Remove the `@media (prefers-color-scheme: dark)` wrapper around the dark theme blocks and rename those selectors to:
     - `.shell[data-theme="fantasy"][data-color-mode="dark"]`
     - `.shell[data-theme="sci-fi"][data-color-mode="dark"]`
     - `.shell[data-theme="modern"][data-color-mode="dark"]`
     Keep their token values verbatim.
- Keep the surface detail rules (Fantasy inset shadow, Sci-fi heading case, Modern panel headings) unchanged.
- Do not change any token value, font stack, radius, or shadow value.

- [ ] **Step 5: Run the tests and build to verify they pass**

Run: `npx vitest run src/dashboard/DashboardShell.test.tsx`
Expected: PASS.

Run: `npm test`
Expected: all tests PASS.

Run: `npm run build`
Expected: PASS with no TypeScript errors.

Run a browser check with `npm run dev` at 1344×720: add four clock timers and open a creature stat block. Toggle the pill and switch themes. Expected: the top and drawer panel heights stay constant while the palette changes.

- [ ] **Step 6: Commit**

```bash
git add src/dashboard/DashboardShell.tsx src/dashboard/DashboardShell.test.tsx src/App.css
git commit -m "feat: apply workspace color mode on the shell" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 6: Document the light/dark pill and run final checks

**Files:**
- Modify: `README.md`
- Include: `docs/superpowers/specs/2026-12-15-light-dark-toggle-design.md`
- Include: `docs/superpowers/plans/2026-12-15-light-dark-toggle.md`

**Interfaces:**
- Consumes: completed light/dark behavior from Tasks 1–5.
- Produces: README feature text and committed spec and plan.

- [ ] **Step 1: Update the README feature list**

Replace the **Workspace Themes** bullet in `README.md` with these two bullets:

```markdown
- **Workspace Themes**: Give each workspace a genre look: Default, Fantasy, Sci-fi, or Modern. Each theme has light and dark variants. The theme is saved with the workspace.
- **Light/Dark Mode**: Switch each workspace between light and dark mode with the sun/moon pill beside the Theme picker. A workspace with no saved choice follows the system setting.
```

- [ ] **Step 2: Run the full verification suite**

Run: `npm test`
Expected: all tests PASS.

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: PASS.

Run: `npm run build`
Expected: PASS with no TypeScript errors.

- [ ] **Step 3: Commit the docs**

```bash
git add README.md docs/superpowers/specs/2026-12-15-light-dark-toggle-design.md docs/superpowers/plans/2026-12-15-light-dark-toggle.md
git commit -m "docs: document workspace light and dark pill" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
