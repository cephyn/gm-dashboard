# Named Workspaces Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the GM save the current layout and active tools as a named workspace, switch between saved workspaces, and create new blank workspaces while keeping the shared library.

**Architecture:** Extend the single JSON document to schemaVersion 2 with embedded `workspaces` and an `activeWorkspaceId`. Session state is read from and written to the active workspace through helpers in `document.ts`. Rust migrates v1 files on load. A sidebar workspace bar drives workspace actions.

**Tech Stack:** Tauri v2, React 19, TypeScript, Vite, Vitest, Rust with Serde.

**Spec:** docs/superpowers/specs/2026-12-14-workspaces-design.md

## Global Constraints

- `SCHEMA_VERSION = 2` in TypeScript and Rust.
- The library stays at the document root and is shared across all workspaces.
- At least one workspace always exists; `activeWorkspaceId` always matches a workspace.
- Session state includes `timers`, `timerGroups`, `panelSizes`, `activeTableIds`, `tableResults`, `trackers`, `openCreatureIds`, `activeCreatureTabId`, and `statBlockDrawerExpanded`.
- Workspace shape is `{ id, name, session }` with no timestamps.
- Empty or whitespace-only workspace names are rejected.
- Duplicate workspace names are allowed.
- One JSON document with atomic save and backup-on-error stays in place.
- No new runtime dependencies.
- Windows is the primary development platform.

## Review Focus

- Deleting a library table or creature referenced by an inactive workspace leaves no dangling ids or links in that workspace.
- Switching, creating, and deleting workspaces never mutates the library or another workspace's session.
- A running timer that elapsed while its workspace was inactive finishes without a chime on switch, and copied timers with the same id never trigger a false chime.
- Workspace invariants hold: empty names, unknown ids, and deleting the last workspace are rejected by the reducer and backed by UI rules.
- Loading a v1 file preserves all library and live session values, and an invalid v2 document is backed up without being overwritten.

---

### Task 1: Add `activeSession` accessor and migrate session consumers

**Files:**
- Modify: `src/dashboard/document.ts`
- Modify: `src/dashboard/document.test.ts`
- Modify: `src/dashboard/DashboardContext.tsx`
- Modify: `src/dashboard/DashboardShell.tsx`
- Modify: `src/dashboard/Sidebar.tsx`
- Modify: `src/features/creatures/CreatureDrawer.tsx`
- Modify: `src/features/health/HealthPanel.tsx`
- Modify: `src/features/health/search.ts`
- Modify: `src/features/tables/TableTiles.tsx`
- Modify: `src/features/tables/TableSidebarPanel.tsx`
- Modify: `src/features/timers/TimerEditor.tsx`
- Modify: `src/features/timers/TimerSidebarPanel.tsx`
- Modify: `src/features/timers/TimerStrip.tsx`
- Modify: `src/features/timers/search.ts`
- Modify: `src/dashboard/DashboardContext.test.tsx`
- Modify: `src/dashboard/DashboardShell.test.tsx`
- Modify: `src/dashboard/search.test.ts`
- Modify: `src/dashboard/reducer.test.ts`
- Modify: `src/features/timers/Timers.test.tsx`
- Modify: `src/features/health/Health.test.tsx`
- Modify: `src/features/tables/Tables.test.tsx`
- Modify: `src/features/creatures/Creatures.test.tsx`

**Interfaces:**
- Consumes: existing `AppDocument` and `SessionState` types.
- Produces: `activeSession(document: AppDocument): SessionState` in `src/dashboard/document.ts`. Task 1 implements it temporarily as `return document.session;`; Task 2 replaces the body with the active-workspace lookup. Task 2's `activeSession` keeps this signature.

- [ ] **Step 1: Write the failing test**

Add to `src/dashboard/document.test.ts`:

```ts
import { activeSession } from "./document";

it("exposes the active session", () => {
  const document = createEmptyDocument();
  expect(activeSession(document)).toBe(document.session);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/dashboard/document.test.ts`
Expected: FAIL because `activeSession` is not exported.

- [ ] **Step 3: Implement `activeSession` in `src/dashboard/document.ts`**

```ts
export function activeSession(document: AppDocument): SessionState {
  return document.session;
}
```

Add `SessionState` to the type imports from `./types`.

- [ ] **Step 4: Migrate every non-reducer session access to `activeSession(...)`**

Replace direct `document.session`, `state.session`, `next.session`, `saved.session`, and `storage.saves[...].session` reads with `activeSession(...)` in every file listed above except `src/dashboard/reducer.ts`, which Task 2 rewrites. Import `activeSession` from `./document` or `../../dashboard/document` as the path requires. Mutating tests such as `document.session.timers = ...` become `activeSession(document).timers = ...`. Do not change behavior.

- [ ] **Step 5: Run the test and build to verify everything passes**

Run: `npm test`
Expected: all tests PASS.
Run: `npm run build`
Expected: PASS with no TypeScript errors.

- [ ] **Step 6: Commit**

```bash
git add src
git commit -m "refactor: route session access through activeSession" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 2: Workspace schema v2, factories, and reducer actions

**Files:**
- Modify: `src/dashboard/types.ts`
- Modify: `src/dashboard/document.ts`
- Modify: `src/dashboard/document.test.ts`
- Modify: `src/dashboard/reducer.ts`
- Modify: `src/dashboard/reducer.test.ts`

**Interfaces:**
- Consumes: `activeSession(document)` from Task 1.
- Produces:
  - `type Workspace = { id: string; name: string; session: SessionState }`
  - `type AppDocument = { schemaVersion: 2; library: LibraryState; workspaces: Workspace[]; activeWorkspaceId: string }`
  - `SCHEMA_VERSION = 2 as const`
  - `DEFAULT_WORKSPACE_NAME = "Default"`, `UNTITLED_WORKSPACE_NAME = "Untitled workspace"`
  - `createEmptySession(): SessionState`
  - `createWorkspace(overrides?: { id?: string; name?: string; session?: SessionState }): Workspace` — defaults to a new id, `UNTITLED_WORKSPACE_NAME`, and `createEmptySession()`.
  - `activeWorkspace(document: AppDocument): Workspace` — returns the workspace matching `activeWorkspaceId`; throws `Error` when missing.
  - `activeSession(document: AppDocument): SessionState` — returns `activeWorkspace(document).session`.
  - `createEmptyDocument(): AppDocument` — one workspace named `DEFAULT_WORKSPACE_NAME` with an empty session, active.
  - New reducer actions:
    - `{ type: "SWITCH_WORKSPACE"; id: string }`
    - `{ type: "CREATE_WORKSPACE"; id: string; name: string }`
    - `{ type: "SAVE_WORKSPACE_AS"; id: string; name: string }`
    - `{ type: "RENAME_WORKSPACE"; id: string; name: string }`
    - `{ type: "DELETE_WORKSPACE"; id: string }`

- [ ] **Step 1: Write failing workspace tests**

Update `src/dashboard/document.test.ts`:
- Empty document expectation:
  - `schemaVersion` is `2`.
  - `library` is `{ tables: [], creatures: [] }`.
  - `workspaces` has one workspace with `name: "Default"`, `session: createEmptySession()`.
  - `activeWorkspaceId` equals that workspace's `id`.
- `createWorkspace()` defaults to a truthy id, `name: "Untitled workspace"`, and an empty session.
- `createWorkspace({ id: "ws-2", name: "Combat", session })` uses the supplied values.
- `activeWorkspace(document)` returns the workspace whose id is `activeWorkspaceId`, and throws when `activeWorkspaceId` is unknown.
- `activeSession(document)` returns the active workspace's session.

In `src/dashboard/reducer.test.ts`, update `makeState` so it builds a v2 document:

```ts
const state = createEmptyDocument();
state.library = { tables: init.tables ?? [], creatures: init.creatures ?? [] };
const session: SessionState = {
  ...activeSession(state),
  timers: init.timers ?? [],
  timerGroups: init.timerGroups ?? [],
  activeTableIds: init.activeTableIds ?? [],
  tableResults: init.tableResults ?? {},
  trackers: init.trackers ?? [],
  openCreatureIds: init.openCreatureIds ?? [],
  activeCreatureTabId: init.activeCreatureTabId ?? null,
  statBlockDrawerExpanded: init.statBlockDrawerExpanded ?? false,
};
state.workspaces = state.workspaces.map((workspace) =>
  workspace.id === state.activeWorkspaceId ? { ...workspace, session } : workspace,
);
return state;
```

Import `activeSession`, `createWorkspace`, `createEmptySession` from `./document` and `SessionState` from `./types` as needed. Keep all existing assertions using `activeSession(...)`. Add tests:

```ts
describe("workspaces", () => {
  it("creates a blank workspace and switches to it without touching the library", ...);
  it("saves the current session as a deep-copied named workspace and switches to it", ...);
  it("rejects blank workspace names and duplicate workspace ids", ...);
  it("switches active workspace and keeps session edits isolated", ...);
  it("renames a workspace and ignores blank or unchanged names", ...);
  it("deletes a workspace by selecting the next or previous workspace and blocks deleting the last one", ...);
  it("deletes a table from every workspace", ...);
  it("deletes a creature from every workspace, closing tabs and clearing tracker links", ...);
});
```

Test values:
- `CREATE_WORKSPACE { id: "ws-2", name: "Combat" }` appends a workspace whose session equals `createEmptySession()` and makes `"ws-2"` active; library entries remain.
- `SAVE_WORKSPACE_AS { id: "ws-2", name: "Combat" }` deep-copies the active session, including tracker current values, timer status/remaining time, table results, and panel sizes. Then dispatch `ADJUST_TRACKER` and assert the source workspace tracker is unchanged. Name `"   "` and an existing id are no-ops. Duplicate names with a new id are allowed.
- `SWITCH_WORKSPACE` with a missing id or current id returns the same state reference. After switching, `ADD_TRACKER` changes only the active workspace.
- `RENAME_WORKSPACE` trims the name; blank, missing id, and unchanged names return the same state reference.
- `DELETE_WORKSPACE` activates the next workspace when one exists, otherwise the previous one. Deleting with only one workspace, or a missing id, returns the same state reference.
- `DELETE_TABLE` removes the table id from `activeTableIds` and `tableResults` in every workspace.
- `DELETE_CREATURE` closes the creature tab in every workspace and clears `creatureId` on linked trackers in every workspace.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/dashboard/document.test.ts src/dashboard/reducer.test.ts`
Expected: FAIL on schema version, missing helpers, and unknown actions.

- [ ] **Step 3: Implement types and factories**

In `src/dashboard/types.ts`, add `Workspace` and change `AppDocument` to the v2 shape above. Remove the root `session` field.

In `src/dashboard/document.ts`:
- Set `SCHEMA_VERSION = 2 as const`.
- Extract the current empty session literal into `createEmptySession()`.
- Implement `createWorkspace`, `activeWorkspace`, `activeSession`, and the new `createEmptyDocument` as specified in Interfaces.
- Keep existing entity factories unchanged.

- [ ] **Step 4: Implement reducer routing and actions**

In `src/dashboard/reducer.ts`:
- Replace `withSession` with:

```ts
function updateActiveSession(
  state: AppDocument,
  update: (session: SessionState) => SessionState,
): AppDocument {
  const workspace = activeWorkspace(state);
  const session = update(workspace.session);
  if (session === workspace.session) return state;
  return {
    ...state,
    workspaces: state.workspaces.map((candidate) =>
      candidate.id === workspace.id ? { ...candidate, session } : candidate,
    ),
  };
}
```

- Convert `updateTimer`, `pruneTimerGroups`, and `closeCreatureTab` to operate on `SessionState`. Every existing session action calls `updateActiveSession` and returns the original state when the update returns the same session.
- Add the five workspace actions with the validation and selection rules in Step 1. Use `trim()` on names. Use `structuredClone(activeWorkspace(state).session)` for `SAVE_WORKSPACE_AS`.
- Add `removeTableFromSession(session, tableId)` and `removeCreatureFromSession(session, creatureId)` helpers. `DELETE_TABLE` maps all workspaces through the table helper; `DELETE_CREATURE` maps all workspaces through the creature helper. Preserve the workspace array identity when the library entry does not exist.
- Keep `HYDRATE` returning `action.document`.

- [ ] **Step 5: Run tests and build to verify they pass**

Run: `npx vitest run src/dashboard/document.test.ts src/dashboard/reducer.test.ts`
Expected: PASS.
Run: `npm test`
Expected: all tests PASS.
Run: `npm run build`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/dashboard
git commit -m "feat: add embedded workspaces with schema v2" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 3: Rust storage v2 and v1 migration

**Files:**
- Modify: `src-tauri/src/storage.rs`

**Interfaces:**
- Consumes: existing `Library`, `Session`, and entity structs.
- Produces:
  - `const SCHEMA_VERSION: u32 = 2;`
  - `const DEFAULT_WORKSPACE_ID: &str = "default";`
  - `const DEFAULT_WORKSPACE_NAME: &str = "Default";`
  - `Workspace { id: String, name: String, session: Session }`
  - `AppDocument { schema_version: u32, library: Library, workspaces: Vec<Workspace>, active_workspace_id: String }`
  - Private `V1AppDocument { schema_version: u32, library: Library, session: Session }`
  - `fn migrate_v1(document: V1AppDocument) -> AppDocument`
  - `fn validate_document(document: &AppDocument) -> Result<(), String>` — fails when `workspaces` is empty or no workspace id equals `active_workspace_id`.

- [ ] **Step 1: Write failing Rust tests**

In `src-tauri/src/storage.rs` tests:
- Update `sample_document()` to the v2 shape: `schema_version: 2`, one workspace `{ id: "default", name: "Default", session: ... }`, and `active_workspace_id: "default"`. Update JSON path assertions from `session` to `workspaces[0].session`.
- Update `unsupported_schema_version_is_backed_up_and_errors` to use version `3`.
- Update the omitted-optional-fields test JSON to wrap the session in `workspaces: [{ id: "default", name: "Default", session: ... }]` and `activeWorkspaceId: "default"`.
- Update `load_outcome_serializes_to_typescript_shape` to expect `schemaVersion: 2` and a `workspaces` array.
- Add:

```rust
#[test]
fn v1_document_migrates_to_default_workspace() { ... }

#[test]
fn v2_with_unknown_active_workspace_is_backed_up_and_errors() { ... }

#[test]
fn v2_with_no_workspaces_is_backed_up_and_errors() { ... }
```

The migration test writes a v1 JSON document with a table, creature, running timer, tracker, active table id, roll result, open creature tab, and custom panel sizes. It asserts `load_from_path` returns `Ok` with:
- `schema_version == 2`
- same `library`
- one workspace `{ id: "default", name: "Default", session: <old session> }`
- `active_workspace_id == "default"`
Then calls `save_to_path` and asserts the saved JSON has `schemaVersion == 2` and `workspaces[0].session` values. The two invalid-v2 tests write the sample document with a broken invariant, assert `LoadOutcome::Error`, assert the original path is gone, and assert exactly one backup file exists in the directory.

- [ ] **Step 2: Run Rust tests to verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: FAIL to compile or fail on schema version 2.

- [ ] **Step 3: Implement the v2 structs, migration, and validation**

Change `load_from_path` to parse `serde_json::Value` first:
- `schemaVersion == 1`: deserialize `V1AppDocument`, return `Ok { document: migrate_v1(v1) }`.
- `schemaVersion == 2`: deserialize `AppDocument`, run `validate_document`. On `Err(reason)`, call `backup_and_error(path, format!("Invalid app data: {reason}."))`.
- Any other numeric version: existing `"Unsupported schema version {}."` backup-and-error path.
- Missing `schemaVersion` or malformed JSON: existing `"Invalid app data: ..."` backup-and-error path.

`migrate_v1` wraps the old session in one workspace with `DEFAULT_WORKSPACE_ID` and `DEFAULT_WORKSPACE_NAME`, sets `active_workspace_id` to that id, and sets `schema_version: 2`.

Leave `save_to_path` atomic replacement unchanged; it now serializes v2 documents.

- [ ] **Step 4: Run Rust tests to verify they pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/storage.rs
git commit -m "feat: store workspaces in schema v2 and migrate v1 data" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 4: Sidebar workspace bar and dialogs

**Files:**
- Create: `src/dashboard/WorkspaceBar.tsx`
- Create: `src/dashboard/WorkspaceBar.test.tsx`
- Modify: `src/dashboard/Sidebar.tsx`
- Modify: `src/App.css`

**Interfaces:**
- Consumes: `createId`, `DEFAULT_WORKSPACE_NAME` / `UNTITLED_WORKSPACE_NAME`, `useDashboard`, `Modal`, `ConfirmDialog`, and the workspace reducer actions from Task 2.
- Produces: `export function WorkspaceBar()` with no props.

- [ ] **Step 1: Write failing UI tests in `src/dashboard/WorkspaceBar.test.tsx`**

Use `renderWithDashboard(<WorkspaceBar />, document)` and an async `waitForLoad` helper matching `Timers.test.tsx`.

Tests:
- `renders workspace names and switches on select change`: two workspaces with different sessions and a shared table; change `screen.getByLabelText("Workspace")` to the second id; assert `<select>` value, `readDocument().activeWorkspaceId`, library unchanged, and active session from the second workspace.
- `creates a new blank workspace and keeps the library`: click `New blank`; assert a new active workspace named `"Untitled workspace"` with `createEmptySession()` and the library intact.
- `saves the current session as a named workspace`: configure active session with a tracker value of 7; click `Save as…`; open dialog `Save workspace as`; submit empty name; expect `role="alert"` text `Workspace name is required.` and no new workspace; enter `Combat`, click `Save` in the dialog; assert new active workspace named `Combat` with the tracker value 7.
- `renames the active workspace and validates the name`: click `Rename`; assert input prefilled; submit blank; expect validation alert; enter `Prep`; click dialog `Rename`; assert workspace name `Prep`.
- `deletes the active workspace after confirmation and blocks deleting the last one`: with one workspace assert `Delete` is disabled; with two workspaces click `Delete`, assert dialog `Delete workspace`, confirm with dialog `Delete`, assert active workspace removed and neighbor active.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/dashboard/WorkspaceBar.test.tsx`
Expected: FAIL because `WorkspaceBar.tsx` does not exist.

- [ ] **Step 3: Implement `WorkspaceBar`**

In `src/dashboard/WorkspaceBar.tsx`:
- Read `document`, `dispatch` from `useDashboard()`.
- Render a `<section aria-label="Workspace">` with `<h2 className="sidebar__heading">Workspace</h2>`.
- Render `<select aria-label="Workspace" value={activeWorkspaceId}>` with one `<option value={workspace.id}>` per workspace in array order. On change dispatch `SWITCH_WORKSPACE`.
- Render buttons with visible text `New blank`, `Save as…`, `Rename`, and `Delete`. `Delete` is disabled when `workspaces.length === 1`.
- `New blank` dispatches `CREATE_WORKSPACE` with `{ id: createId(), name: UNTITLED_WORKSPACE_NAME }`.
- `Save as…` and `Rename` open `Modal` titled `Save workspace as` and `Rename workspace`. Inside each dialog render a form with a label `Workspace name` and an input, an error paragraph with `className="form-error"` and `role="alert"` when validation fails, buttons `Cancel` and submit `Save` or `Rename`, and dispatch `SAVE_WORKSPACE_AS` or `RENAME_WORKSPACE` with `createId()` for save-as. Trim input; empty input shows `Workspace name is required.` and does not dispatch. Close the dialog on success or Cancel.
- `Delete` opens `ConfirmDialog` with title `Delete workspace`, message `Delete workspace "<name>"? Its active tools and layout are removed. The library is not changed.`, and `confirmLabel="Delete"`. Confirm dispatches `DELETE_WORKSPACE` and closes the dialog.
- Reset dialog error and input when opening a dialog. Rename prefills with the active workspace name; Save as starts empty.

- [ ] **Step 4: Add the workspace bar to the sidebar and styles**

In `src/dashboard/Sidebar.tsx`, render `<WorkspaceBar />` as the first child of `<aside>`.

In `src/App.css`, add `.workspace-bar` and `.workspace-bar__actions` styles near the `.sidebar` rules. Use the existing CSS variables and stacking: vertical flex column with small gap, full-width select, action buttons in a wrapping row. Add `.workspace-dialog` form layout styles using the existing form and confirm-dialog patterns.

- [ ] **Step 5: Run tests and build to verify they pass**

Run: `npx vitest run src/dashboard/WorkspaceBar.test.tsx`
Expected: PASS.
Run: `npm test`
Expected: all tests PASS.
Run: `npm run build`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/dashboard/WorkspaceBar.tsx src/dashboard/WorkspaceBar.test.tsx src/dashboard/Sidebar.tsx src/App.css
git commit -m "feat: add sidebar workspace switcher and dialogs" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 5: Suppress timer chime on workspace switch

**Files:**
- Modify: `src/features/timers/TimerStrip.tsx`
- Modify: `src/features/timers/Timers.test.tsx`

**Interfaces:**
- Consumes: `document.activeWorkspaceId`, `activeSession(document).timers` from Task 2.
- Produces: no public API change. `TimerStrip` keeps a previous-status record scoped to the active workspace and a suppressed-id set for timers already elapsed when the workspace becomes active.

- [ ] **Step 1: Write failing tests in `src/features/timers/Timers.test.tsx`**

Add a test-local probe and import `activeSession`, `createEmptySession`, `createWorkspace` from `../../dashboard/document` and `useDashboard` from `../../dashboard/DashboardContext`:

```tsx
function SwitchWorkspaceProbe({ target }: { target: string }) {
  const { dispatch } = useDashboard();
  return (
    <button type="button" onClick={() => dispatch({ type: "SWITCH_WORKSPACE", id: target })}>
      switch workspace
    </button>
  );
}
```

Build multi-workspace fixtures with `createEmptyDocument()`, `createWorkspace({ id: "ws-2", name: "Other", session: createEmptySession() })`, push the second workspace onto `document.workspaces`, and set `document.activeWorkspaceId` to the workspace under test.

Add tests:
- `switching to a workspace with an elapsed running timer finishes it without a chime`: install fake audio context; workspace A is active with no timers; workspace B has an unmuted timer with `status: "running"`, `endsAt: start - 1_000`, `remainingMs: 1_000`; render `<TimerStrip />` plus `<SwitchWorkspaceProbe target="ws-2" />`; wait for load; click `switch workspace`; advance timers by 1_000 ms; assert `oscillators` has length 0; assert the timer displays `Done` and `activeSession(readDocument())` timer status is `finished`.
- `does not chime for copied timers with the same id across workspaces`: workspace A active has a running timer `id: "shared"` with future `endsAt`; workspace B has an unmuted timer `id: "shared"` with `status: "finished"` and `remainingMs: 0`; render and switch to B; advance timers; assert `oscillators` has length 0.

Keep the existing normal finish chime test passing unchanged.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/features/timers/Timers.test.tsx`
Expected: the two new tests FAIL because chimes play (or the probing assertions fail).

- [ ] **Step 3: Implement workspace-scoped chime tracking in `TimerStrip`**

Replace `previousStatusesRef` with a ref holding `{ workspaceId: string; statuses: Map<string, TimerStatus> } | null` plus a `suppressedIdsRef = useRef<Set<string>>(new Set())`.

In the timer effect (dependent on `timers` and `document.activeWorkspaceId`):
1. Build the new status map from `timers`.
2. If there is no previous record, store `{ workspaceId, statuses }` and return without chime.
3. If `previous.workspaceId !== workspaceId`, add every timer with `status === "running"`, `endsAt !== undefined`, and `endsAt <= Date.now()` to the suppressed set, store the new record, and return without chime. Finished timers in the target workspace also produce no chime because of this early return.
4. Otherwise compute candidates where `previous.statuses.get(timer.id) === "running"`, current status is `"finished"`, and `!timer.muted`. Remove every finished timer id from the suppressed set. Play `playChime()` once only if at least one candidate was not in the suppressed set before removal.
5. Store the new `{ workspaceId, statuses }`.

Use `activeSession(document).timers` for `timers`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/features/timers/Timers.test.tsx`
Expected: PASS, including the existing chime tests.

- [ ] **Step 5: Run full verification**

Run: `npm test`
Expected: all tests PASS.
Run: `npm run build`
Expected: PASS.
Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: all tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/features/timers/TimerStrip.tsx src/features/timers/Timers.test.tsx
git commit -m "fix: suppress timer chime when switching workspaces" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
