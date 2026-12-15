# RPG Genre Themes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add per-workspace visual themes (Default, Fantasy, Sci-fi, Modern) with light and dark variants that follow the system color mode.

**Architecture:** Each workspace stores an optional `theme` id in the existing schema v2 document. A typed theme module lists theme ids and resolves missing or unknown values to Default. `DashboardShell` sets `data-theme` on `.shell`, and CSS token blocks in `App.css` override the existing CSS variables, typography, and surface details. Rust storage mirrors the optional theme field.

**Tech Stack:** Tauri v2, React 19, TypeScript, Vite, Vitest, React Testing Library, Rust with Serde.

**Spec:** docs/superpowers/specs/2026-12-15-rpg-themes-design.md

## Global Constraints

- Four built-in themes: Default, Fantasy, Sci-fi, Modern.
- Keep `SCHEMA_VERSION = 2` in TypeScript and Rust. Do not add a migration.
- `Workspace.theme` is optional. Missing or unknown values resolve to `"default"` in the UI.
- Rust `Workspace.theme` is `Option<WorkspaceTheme>` with `#[serde(default, skip_serializing_if = "Option::is_none")]`. Rust theme values serialize as `"default"`, `"fantasy"`, `"sci-fi"`, and `"modern"`.
- **Save as…** copies the active workspace theme. **New blank** starts with Default.
- Themes follow system light/dark through `prefers-color-scheme`. Do not add a manual light/dark control.
- Apply the theme with `data-theme` on the `.shell` element. Dialogs live inside `.shell` and inherit the theme.
- Use the exact token values, font stacks, radii, and shadows from the spec section "Theme tokens and looks".
- Text buttons use `var(--button-radius)`. `.icon-button` and the shared `input, textarea, select` rule keep `var(--radius)`.
- Use system fonts only. No new dependencies and no network font loads.
- Do not commit the untracked `.superpowers/` directory.
- Commit trailer: `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`.

## Review Focus

- A v2 document whose workspaces omit `theme` loads with Default and does not gain a required theme field.
- An unknown theme id falls back to Default in UI state, while the Rust loader rejects it through the existing backup-and-error path.
- Switching between themed workspaces updates `.shell[data-theme]` and the Theme select without mixing session data or themes.
- Save as copies the source theme; New blank starts with Default.
- No-op theme dispatches and theme edits on one workspace leave other workspaces and session data unchanged.

---

### Task 1: Theme metadata and workspace model

**Files:**
- Modify: `src/dashboard/types.ts`
- Create: `src/dashboard/themes.ts`
- Create: `src/dashboard/themes.test.ts`
- Modify: `src/dashboard/document.ts`
- Modify: `src/dashboard/document.test.ts`

**Interfaces:**
- Consumes: existing `Workspace` type and `createWorkspace` factory.
- Produces:
  - `export type WorkspaceTheme = "default" | "fantasy" | "sci-fi" | "modern";`
  - `Workspace.theme?: WorkspaceTheme`
  - `DEFAULT_THEME: WorkspaceTheme`
  - `THEME_OPTIONS: ReadonlyArray<{ id: WorkspaceTheme; label: string }>`
  - `isWorkspaceTheme(value: unknown): value is WorkspaceTheme`
  - `workspaceTheme(workspace: Workspace): WorkspaceTheme`
  - `createWorkspace(overrides?: { id?: string; name?: string; theme?: WorkspaceTheme; session?: SessionState }): Workspace`

- [ ] **Step 1: Write the failing theme tests**

Create `src/dashboard/themes.test.ts`:

```ts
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
```

Add to `src/dashboard/document.test.ts`:

```ts
it("stores an optional workspace theme only when provided", () => {
  const plain = createWorkspace({ id: "ws-plain", name: "Plain" });
  expect("theme" in plain).toBe(false);
  const fantasy = createWorkspace({ id: "ws-fantasy", name: "Fantasy", theme: "fantasy" });
  expect(fantasy.theme).toBe("fantasy");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/dashboard/themes.test.ts src/dashboard/document.test.ts`
Expected: FAIL because `./themes` and the `theme` override do not exist.

- [ ] **Step 3: Implement the model and theme module**

In `src/dashboard/types.ts`, add `WorkspaceTheme` and add `theme?: WorkspaceTheme;` to `Workspace`.

In `src/dashboard/document.ts`, import `WorkspaceTheme` and update `createWorkspace` to return the `theme` property only when `overrides?.theme !== undefined`.

Create `src/dashboard/themes.ts` with the interfaces listed above. `isWorkspaceTheme` checks membership in `THEME_OPTIONS`. `workspaceTheme` returns `workspace.theme` when valid and `DEFAULT_THEME` otherwise.

- [ ] **Step 4: Run the tests and build to verify they pass**

Run: `npx vitest run src/dashboard/themes.test.ts src/dashboard/document.test.ts`
Expected: PASS.

Run: `npm run build`
Expected: PASS with no TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/dashboard/types.ts src/dashboard/themes.ts src/dashboard/themes.test.ts src/dashboard/document.ts src/dashboard/document.test.ts
git commit -m "feat: add workspace theme model" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 2: Reducer theme action and Save-as copy

**Files:**
- Modify: `src/dashboard/reducer.ts`
- Modify: `src/dashboard/reducer.test.ts`

**Interfaces:**
- Consumes: `WorkspaceTheme`, `isWorkspaceTheme`, `workspaceTheme`, and `createWorkspace({ theme })` from Task 1.
- Produces: `DashboardAction` variant `{ type: "SET_WORKSPACE_THEME"; id: string; theme: WorkspaceTheme }`.

- [ ] **Step 1: Write the failing reducer tests**

Add to `describe("workspaces", ...)` in `src/dashboard/reducer.test.ts`:

```ts
it("sets one workspace theme and ignores no-op or invalid updates", () => {
  const state = makeState();
  const firstId = state.activeWorkspaceId;
  const second = createWorkspace({ id: "ws-2", name: "Combat", theme: "sci-fi" });
  const seeded: AppDocument = {
    ...state,
    workspaces: [...state.workspaces, second],
    activeWorkspaceId: second.id,
  };

  expect(
    dashboardReducer(seeded, {
      type: "SET_WORKSPACE_THEME",
      id: firstId,
      theme: "default",
    }),
  ).toBe(seeded);

  const themed = dashboardReducer(seeded, {
    type: "SET_WORKSPACE_THEME",
    id: firstId,
    theme: "fantasy",
  });
  expect(themed.workspaces.find((workspace) => workspace.id === firstId)?.theme).toBe(
    "fantasy",
  );
  expect(themed.workspaces.find((workspace) => workspace.id === "ws-2")?.theme).toBe(
    "sci-fi",
  );
  expect(themed.activeWorkspaceId).toBe(second.id);

  expect(
    dashboardReducer(themed, {
      type: "SET_WORKSPACE_THEME",
      id: firstId,
      theme: "fantasy",
    }),
  ).toBe(themed);
  expect(
    dashboardReducer(themed, {
      type: "SET_WORKSPACE_THEME",
      id: "missing",
      theme: "modern",
    }),
  ).toBe(themed);
  expect(
    dashboardReducer(themed, {
      type: "SET_WORKSPACE_THEME",
      id: firstId,
      theme: "horror" as never,
    }),
  ).toBe(themed);
});

it("copies the theme on Save as and starts New blank with Default", () => {
  const state = makeState();
  const sourceId = state.activeWorkspaceId;
  const themed = dashboardReducer(state, {
    type: "SET_WORKSPACE_THEME",
    id: sourceId,
    theme: "modern",
  });

  const saved = dashboardReducer(themed, {
    type: "SAVE_WORKSPACE_AS",
    id: "ws-2",
    name: "Modern prep",
  });
  expect(saved.workspaces.find((workspace) => workspace.id === "ws-2")?.theme).toBe(
    "modern",
  );

  const blank = dashboardReducer(saved, {
    type: "CREATE_WORKSPACE",
    id: "ws-3",
    name: "Blank",
  });
  expect(blank.workspaces.find((workspace) => workspace.id === "ws-3")?.theme).toBeUndefined();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/dashboard/reducer.test.ts`
Expected: FAIL because `SET_WORKSPACE_THEME` is not in the action union.

- [ ] **Step 3: Implement the action and Save-as theme copy**

In `src/dashboard/reducer.ts`:
- Import `WorkspaceTheme` from `./types` and `isWorkspaceTheme`, `workspaceTheme` from `./themes`.
- Add `| { type: "SET_WORKSPACE_THEME"; id: string; theme: WorkspaceTheme }` to `DashboardAction`.
- In `SAVE_WORKSPACE_AS`, read `const source = activeWorkspace(state)` and pass `theme: source.theme` plus `session: structuredClone(source.session)` to `createWorkspace`.
- Add this case before `ADD_TABLE`:

```ts
case "SET_WORKSPACE_THEME": {
  if (!isWorkspaceTheme(action.theme)) return state;
  const workspace = state.workspaces.find((candidate) => candidate.id === action.id);
  if (!workspace || workspaceTheme(workspace) === action.theme) return state;
  return {
    ...state,
    workspaces: state.workspaces.map((candidate) =>
      candidate.id === action.id ? { ...candidate, theme: action.theme } : candidate,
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
git commit -m "feat: persist workspace theme changes" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 3: Rust storage theme field

**Files:**
- Modify: `src-tauri/src/storage.rs`

**Interfaces:**
- Consumes: existing `Workspace` Rust struct, v1 migration, and storage tests.
- Produces: `pub enum WorkspaceTheme` with variants `Default`, `Fantasy`, `SciFi`, `Modern`, and `Workspace.theme: Option<WorkspaceTheme>`.

- [ ] **Step 1: Write the failing Rust tests**

Add to `mod tests` in `src-tauri/src/storage.rs`:

```rust
#[test]
fn workspace_theme_round_trips_and_is_omitted_when_none() {
    let mut doc = sample_document();
    doc.workspaces[0].theme = Some(WorkspaceTheme::SciFi);
    let value = serde_json::to_value(&doc).unwrap();
    assert_eq!(value["workspaces"][0]["theme"], "sci-fi");
    let round_trip: AppDocument = serde_json::from_value(value).unwrap();
    assert_eq!(round_trip.workspaces[0].theme, Some(WorkspaceTheme::SciFi));

    doc.workspaces[0].theme = None;
    let value = serde_json::to_value(&doc).unwrap();
    assert!(value["workspaces"][0].get("theme").is_none());
    let round_trip: AppDocument = serde_json::from_value(value).unwrap();
    assert_eq!(round_trip.workspaces[0].theme, None);
}

#[test]
fn workspace_theme_deserializes_all_known_values() {
    for (label, theme) in [
        ("default", WorkspaceTheme::Default),
        ("fantasy", WorkspaceTheme::Fantasy),
        ("sci-fi", WorkspaceTheme::SciFi),
        ("modern", WorkspaceTheme::Modern),
    ] {
        let mut value = serde_json::to_value(sample_document()).unwrap();
        value["workspaces"][0]["theme"] = serde_json::json!(label);
        let doc: AppDocument = serde_json::from_value(value).unwrap();
        assert_eq!(doc.workspaces[0].theme, Some(theme));
    }
}

#[test]
fn invalid_workspace_theme_is_backed_up_and_errors() {
    let dir = test_dir("invalid-theme");
    let path = dir.join("app-data.json");
    let mut value = serde_json::to_value(sample_document()).unwrap();
    value["workspaces"][0]["theme"] = serde_json::json!("horror");
    std::fs::write(&path, serde_json::to_vec(&value).unwrap()).unwrap();
    let outcome = load_from_path(&path);
    assert!(matches!(outcome, LoadOutcome::Error { .. }));
    assert!(!path.exists());
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
}
```

In `omitted_optional_fields_deserialize_as_none`, add:

```rust
assert_eq!(document.workspaces[0].theme, None);
```

In `v1_document_migrates_to_default_workspace`, add:

```rust
assert_eq!(document.workspaces[0].theme, None);
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: FAIL to compile because `WorkspaceTheme` and `Workspace.theme` do not exist.

- [ ] **Step 3: Implement the Rust theme field**

In `src-tauri/src/storage.rs`:
- Add `WorkspaceTheme` with explicit serde renames:

```rust
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub enum WorkspaceTheme {
    #[serde(rename = "default")]
    Default,
    #[serde(rename = "fantasy")]
    Fantasy,
    #[serde(rename = "sci-fi")]
    SciFi,
    #[serde(rename = "modern")]
    Modern,
}
```

- Add to `Workspace`:

```rust
#[serde(default, skip_serializing_if = "Option::is_none")]
pub theme: Option<WorkspaceTheme>,
```

- Set `theme: None` in the `Workspace` literal in `migrate_v1` and in `sample_document`.

- [ ] **Step 4: Run the Rust tests to verify they pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/storage.rs
git commit -m "feat: store workspace theme in app data" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 4: Theme picker in the workspace block

**Files:**
- Modify: `src/dashboard/WorkspaceBar.tsx`
- Modify: `src/dashboard/WorkspaceBar.test.tsx`
- Modify: `src/App.css`

**Interfaces:**
- Consumes: `THEME_OPTIONS`, `workspaceTheme`, `SET_WORKSPACE_THEME`.
- Produces: a `Theme` labeled `<select>` in `WorkspaceBar` that dispatches `SET_WORKSPACE_THEME` for the active workspace.

- [ ] **Step 1: Write the failing WorkspaceBar tests**

Add to `describe("WorkspaceBar", ...)` in `src/dashboard/WorkspaceBar.test.tsx`:

```ts
it("renders theme options and updates the active workspace theme", async () => {
  const document = documentWithSharedTable();
  const first = activeWorkspace(document);
  first.theme = "fantasy";
  const second = createWorkspace({
    id: "workspace-2",
    name: "Combat",
    theme: "sci-fi",
  });
  document.workspaces.push(second);
  const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
  await waitForLoad();

  const themeSelect = screen.getByRole("combobox", { name: "Theme" }) as HTMLSelectElement;
  expect(
    within(themeSelect)
      .getAllByRole("option")
      .map((option) => option.textContent),
  ).toEqual(["Default", "Fantasy", "Sci-fi", "Modern"]);
  expect(themeSelect.value).toBe("fantasy");

  fireEvent.change(themeSelect, { target: { value: "modern" } });
  expect(activeWorkspace(readDocument()).theme).toBe("modern");

  fireEvent.change(screen.getByRole("combobox", { name: "Workspace" }), {
    target: { value: second.id },
  });
  expect(
    (screen.getByRole("combobox", { name: "Theme" }) as HTMLSelectElement).value,
  ).toBe("sci-fi");
});

it("shows Default when the active workspace has no stored theme", async () => {
  renderWithDashboard(<WorkspaceBar />, createEmptyDocument());
  await waitForLoad();

  expect(screen.getByRole("combobox", { name: "Theme" })).toHaveValue("default");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/dashboard/WorkspaceBar.test.tsx`
Expected: FAIL because no Theme combobox exists.

- [ ] **Step 3: Implement the Theme label and select**

In `src/dashboard/WorkspaceBar.tsx`:
- Import `THEME_OPTIONS`, `workspaceTheme` from `./themes`, and `WorkspaceTheme` from `./types`.
- Compute `const theme = workspaceTheme(activeWorkspace(document));`.
- Insert the label and select between the Workspace select and `.workspace-bar__actions`. Associate the label with the select using `htmlFor={`${id}-theme`}`. Use `theme` as the value and dispatch `SET_WORKSPACE_THEME` with `id: document.activeWorkspaceId` and the cast selected value. Map `THEME_OPTIONS` to `<option>` elements.

In `src/App.css`, add label styling matching the sidebar heading:

```css
.workspace-bar__label {
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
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
git commit -m "feat: add workspace theme picker" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 5: Apply themes on the shell and add theme styles

**Files:**
- Modify: `src/dashboard/DashboardShell.tsx`
- Modify: `src/dashboard/DashboardShell.test.tsx`
- Modify: `src/App.css`

**Interfaces:**
- Consumes: `activeWorkspace` from `./document` and `workspaceTheme` from `./themes`, plus the Theme picker from Task 4.
- Produces: `.shell` renders `data-theme={workspaceTheme(activeWorkspace(document))}`; CSS token blocks style each theme.

- [ ] **Step 1: Write the failing DashboardShell tests**

In `src/dashboard/DashboardShell.test.tsx`, add `activeWorkspace` and `createWorkspace` to the imports from `./document`, then add:

```ts
it("applies the active workspace theme and updates it on select and workspace changes", async () => {
  const initial = createEmptyDocument();
  const first = activeWorkspace(initial);
  first.theme = "fantasy";
  const second = createWorkspace({ id: "ws-2", name: "Sci-fi", theme: "sci-fi" });
  initial.workspaces.push(second);
  renderWithDashboard(<DashboardShell />, initial);
  await screen.findByLabelText(SEARCH_LABEL);

  const shell = document.querySelector<HTMLElement>(".shell") as HTMLElement;
  expect(shell).toHaveAttribute("data-theme", "fantasy");

  fireEvent.change(screen.getByRole("combobox", { name: "Theme" }), {
    target: { value: "modern" },
  });
  expect(shell).toHaveAttribute("data-theme", "modern");

  fireEvent.change(screen.getByRole("combobox", { name: "Workspace" }), {
    target: { value: second.id },
  });
  expect(shell).toHaveAttribute("data-theme", "sci-fi");
});

it("uses Default for a workspace with no stored or unknown theme", async () => {
  const first = createEmptyDocument();
  renderWithDashboard(<DashboardShell />, first);
  await screen.findByLabelText(SEARCH_LABEL);
  const shell = document.querySelector<HTMLElement>(".shell") as HTMLElement;
  expect(shell).toHaveAttribute("data-theme", "default");
  cleanup();

  const second = createEmptyDocument();
  activeWorkspace(second).theme = "horror" as never;
  renderWithDashboard(<DashboardShell />, second);
  await screen.findByLabelText(SEARCH_LABEL);
  expect(document.querySelector(".shell")).toHaveAttribute("data-theme", "default");
});
```

Add `cleanup` to the imports from `@testing-library/react`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/dashboard/DashboardShell.test.tsx`
Expected: FAIL because `.shell` has no `data-theme` attribute.

- [ ] **Step 3: Set `data-theme` on the shell**

In `src/dashboard/DashboardShell.tsx`:
- Import `activeWorkspace` from `./document` and `workspaceTheme` from `./themes`.
- Compute `const theme = workspaceTheme(activeWorkspace(document));`.
- Add `data-theme={theme}` to the `.shell` element.

- [ ] **Step 4: Add font tokens, button radius wiring, and theme token blocks**

In `src/App.css`:
- In `:root`, add `--font-body: Inter, Avenir, Helvetica, Arial, sans-serif;`, `--font-heading: var(--font-body);`, and `--button-radius: var(--radius);`. Replace the literal font stack with `font-family: var(--font-body);`.
- Add a rule setting `font-family: var(--font-heading);` for `h1, h2, h3, .sidebar__heading, .search-group__label, .timer-display, .tracker-values`.
- Change `button` to use `border-radius: var(--button-radius);`. Add `border-radius: var(--radius);` to `.icon-button`. Leave the shared `input, textarea, select` rule on `var(--radius)`.
- Add `font-family: var(--font-body); background-color: var(--bg); color: var(--text);` to `.shell`.
- Add light token blocks for `.shell[data-theme="fantasy"]`, `.shell[data-theme="sci-fi"]`, and `.shell[data-theme="modern"]` using the exact values from the spec's "Theme tokens and looks" section, including `--font-body`, `--font-heading`, and `--button-radius`.
- Add a `@media (prefers-color-scheme: dark)` block after those with the dark token blocks for the same three selectors. Set `--button-radius` to `var(--radius)` for Fantasy and Sci-fi and `999px` for Modern.
- Add surface detail rules:
  - Fantasy: `border-style: double; border-width: 3px;` on `.zone--main`, `.zone--right`, `.timer-strip`, and `.creature-drawer`; `letter-spacing: 0.02em;` on `h1`, `h2`, `h3`.
  - Sci-fi: `text-transform: uppercase; letter-spacing: 0.12em;` on `h1`, `h2`, `h3`, `.sidebar__heading`, and `.search-group__label`.
  - Modern: `color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; font-size: 0.72rem;` on `.timer-strip__header h2`, `.health-panel__header h2`, and `.table-tiles__header h2`.

- [ ] **Step 5: Run the tests and build to verify they pass**

Run: `npx vitest run src/dashboard/DashboardShell.test.tsx`
Expected: PASS.

Run: `npm test`
Expected: all tests PASS.

Run: `npm run build`
Expected: PASS with no TypeScript errors.

- [ ] **Step 6: Commit**

```bash
git add src/dashboard/DashboardShell.tsx src/dashboard/DashboardShell.test.tsx src/App.css
git commit -m "feat: apply genre theme tokens to workspace" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 6: Document workspace themes and run final checks

**Files:**
- Modify: `README.md`
- Include: `docs/superpowers/specs/2026-12-15-rpg-themes-design.md`
- Include: `docs/superpowers/plans/2026-12-15-rpg-themes.md`

**Interfaces:**
- Consumes: completed theme behavior from Tasks 1–5.
- Produces: README feature text and committed spec and plan.

- [ ] **Step 1: Update the README feature list**

Add this bullet after the **Workspaces** bullet in `README.md`:

```markdown
- **Workspace Themes**: Give each workspace a genre look: Default, Fantasy, Sci-fi, or Modern. Each theme has light and dark variants that follow the system color mode. The theme is saved with the workspace.
```

- [ ] **Step 2: Run the full verification suite**

Run: `npm test`
Expected: all tests PASS.

Run: `npm run build`
Expected: PASS with no TypeScript errors.

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: PASS.

- [ ] **Step 3: Commit the docs**

```bash
git add README.md docs/superpowers/specs/2026-12-15-rpg-themes-design.md docs/superpowers/plans/2026-12-15-rpg-themes.md
git commit -m "docs: document workspace genre themes" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
