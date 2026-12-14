# GM Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a system-neutral, local-first GM Dashboard desktop app with timers, health trackers, weighted random tables, creature stat blocks, search, and persistent session state.

**Architecture:** A small dashboard core owns fixed zones, state, search aggregation, and persistence. Four feature modules own their UI, domain helpers, and search providers. A Tauri Rust backend stores one versioned JSON document with atomic writes and backups.

**Tech Stack:** Tauri v2, Rust, React 19, TypeScript 6, Vite 8, Vitest, React Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-14-gm-dashboard-design.md`

## Global Constraints

- Use the existing Tauri v2, React 19, TypeScript, and Vite scaffold. Keep TypeScript strict rules: `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`.
- Add only these runtime/dev packages: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`. Do not add a state library or UI kit.
- The app must stay system neutral. No fixed RPG attributes. Health values can be negative. The app applies no death or wound rules.
- Schema version `1` only. Unsupported or invalid files are backed up, never overwritten automatically.
- Tables and creature stat-block tabs are unique active items. Timers and health trackers are unlimited session instances.
- Each health tracker owns its `step`. Creature links are origin records only. "Track HP" always creates a new tracker.
- Use PowerShell-compatible commands (`;`, no `&&`). Cargo is not on the default shell PATH. Use `$cargo = "$env:USERPROFILE\.cargo\bin\cargo.exe"; & $cargo ...` or prepend `$env:USERPROFILE\.cargo\bin` to `$env:PATH`.
- Interactive controls need accessible names. Component tests use roles, labels, and `data-testid` only where roles/labels cannot identify an item.
- Every commit message ends with:
  `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`

## Review Focus

These user-facing failures are not obvious from individual task names. Each has a test in the task that owns the code.

1. Deleting a library table or creature while active must close active references, remove table results, and clear tracker creature links without deleting trackers. (Task 4 reducer tests)
2. Repeated "Track HP" and multiple same-name instances must create distinct timers and trackers with no deduplication. (Task 4 and Task 9 tests)
3. Timer reload, pause, reset, duration edit, and clock-past-end must stay correct, and running timer ticks must not cause disk writes unless a timer finishes. (Task 4 timer tests; Task 5 save test)
4. Negative or zero health values, zero maximum, and step changes must keep stored values exact while only the display bar clamps. (Task 4 and Task 7 tests)
5. Invalid save files and malformed form input must not crash, overwrite data, or create invalid records; search must handle empty, mixed-case, and multi-token queries. (Task 2, Task 3, Task 6, Task 8, Task 9 tests)

---

## File Structure

```text
src/
  App.tsx
  App.css
  main.tsx
  components/
    Modal.tsx
    ConfirmDialog.tsx
  dashboard/
    types.ts
    document.ts
    weightedRoll.ts
    timerMath.ts
    search.ts
    reducer.ts
    storage.ts
    DashboardContext.tsx
    featureRegistry.tsx
    Sidebar.tsx
    DashboardShell.tsx
  features/
    timers/
      TimerStrip.tsx
      TimerEditor.tsx
      TimerSidebarPanel.tsx
      chime.ts
      search.ts
    health/
      HealthPanel.tsx
      TrackerCard.tsx
      TrackerEditor.tsx
      HealthSidebarPanel.tsx
      search.ts
    tables/
      TableTiles.tsx
      TableEditor.tsx
      TableSidebarPanel.tsx
      search.ts
    creatures/
      CreatureDrawer.tsx
      CreatureStatBlock.tsx
      CreatureEditor.tsx
      CreatureSidebarPanel.tsx
      search.ts
  test/
    setup.ts
    memoryStorage.ts
    renderWithDashboard.tsx
src-tauri/src/
  lib.rs
  storage.rs
```

---

### Task 1: Test Tooling, Document Model, and Factories

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `src/test/setup.ts`
- Create: `src/dashboard/types.ts`
- Create: `src/dashboard/document.ts`
- Test: `src/dashboard/document.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `SCHEMA_VERSION: 1`
  - Types: `RandomTableEntry`, `RandomTable`, `CreatureField`, `Creature`, `TimerStatus`, `Timer`, `HealthTracker`, `RollResult`, `SessionState`, `LibraryState`, `AppDocument`
  - `createId(): string`
  - `createEmptyDocument(): AppDocument`
  - `createRandomTable(overrides?: Partial<RandomTable>): RandomTable`
  - `createCreature(overrides?: Partial<Creature>): Creature`
  - `createTimer(overrides?: Partial<Timer>): Timer`
  - `createTracker(overrides?: Partial<HealthTracker>): HealthTracker`
  - `createTrackerFromCreature(creature: Creature, overrides?: Partial<HealthTracker>): HealthTracker`

- [ ] **Step 1: Install test tooling**

Run: `npm install -D vitest @testing-library/react @testing-library/jest-dom jsdom`

Add `"test": "vitest run"` and `"test:watch": "vitest"` to `package.json` scripts. Create `vitest.config.ts` using `defineConfig` from `vitest/config`, `react()` plugin, `environment: "jsdom"`, and `setupFiles: "./src/test/setup.ts"`. Create `src/test/setup.ts` that imports `@testing-library/jest-dom/vitest`, imports `cleanup`, `afterEach`, and `vi`, calls `afterEach(cleanup)`, and stubs `Element.prototype.scrollIntoView = vi.fn()` because jsdom does not implement it.

- [ ] **Step 2: Write the failing tests**

Create `src/dashboard/document.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  createCreature, createEmptyDocument, createRandomTable, createTimer,
  createTracker, createTrackerFromCreature, SCHEMA_VERSION,
} from "./document";

describe("document factories", () => {
  it("creates an empty version 1 document", () => {
    expect(createEmptyDocument()).toEqual({
      schemaVersion: 1,
      library: { tables: [], creatures: [] },
      session: {
        timers: [], activeTableIds: [], tableResults: {}, trackers: [],
        openCreatureIds: [], activeCreatureTabId: null,
        statBlockDrawerExpanded: false,
      },
    });
    expect(SCHEMA_VERSION).toBe(1);
  });

  it("creates a valid default random table", () => {
    const table = createRandomTable({ name: "Loot" });
    expect(table.id).toBeTruthy();
    expect(table.name).toBe("Loot");
    expect(table.entries).toHaveLength(1);
    expect(table.entries[0]).toMatchObject({ text: "Result", weight: 1 });
  });

  it("derives timer remaining time from duration unless overridden", () => {
    expect(createTimer({ durationMs: 30_000 })).toMatchObject({
      durationMs: 30_000, remainingMs: 30_000, status: "idle", muted: false,
    });
    expect(createTimer({ remainingMs: 5_000 }).remainingMs).toBe(5_000);
  });

  it("derives tracker current value from max unless overridden", () => {
    expect(createTracker({ name: "Goblin", max: 12 })).toMatchObject({
      name: "Goblin", poolLabel: "HP", current: 12, max: 12, step: 1,
    });
    expect(createTracker({ max: 12, current: 4 }).current).toBe(4);
  });

  it("creates a tracker from a creature with or without max HP", () => {
    const goblin = createCreature({ id: "c1", name: "Goblin", maxHp: 9 });
    expect(createTrackerFromCreature(goblin)).toMatchObject({
      name: "Goblin", current: 9, max: 9, poolLabel: "HP", step: 1, creatureId: "c1",
    });
    const blank = createCreature({ id: "c2", name: "Mystery" });
    expect(createTrackerFromCreature(blank)).toMatchObject({
      name: "Mystery", current: 0, max: 0, creatureId: "c2",
    });
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npx vitest run src/dashboard/document.test.ts`
Expected: FAIL because `./document` does not exist.

- [ ] **Step 4: Implement the types and factories**

Create `src/dashboard/types.ts` with the exact `AppDocument` shape from the spec. Use `number` for all numeric fields, `TimerStatus = "idle" | "running" | "paused" | "finished"`, `schemaVersion: 1`, and optional `endsAt`, `creatureId`, `system`, `maxHp`.

Create `src/dashboard/document.ts`:
- `createId()` returns `crypto.randomUUID()`.
- `createEmptyDocument()` returns the structure asserted above.
- `createRandomTable` defaults: `name: "New Table"`, `description: ""`, `tags: []`, one entry `{ id: createId(), text: "Result", weight: 1 }`; apply `overrides` last.
- `createCreature` defaults: `name: "New Creature"`, `tags: []`, `fields: []`, `notes: ""`, optional fields omitted; apply `overrides` last.
- `createTimer`: compute `durationMs = overrides?.durationMs ?? 60_000`; defaults `name: "Timer"`, `remainingMs: overrides?.remainingMs ?? durationMs`, `status: "idle"`, `muted: false`; apply `overrides` last.
- `createTracker`: compute `max = overrides?.max ?? 0`; defaults `name: "Tracker"`, `poolLabel: "HP"`, `max`, `current: overrides?.current ?? max`, `step: 1`, `note: ""`; apply `overrides` last.
- `createTrackerFromCreature(creature, overrides)`: use `const hp = creature.maxHp ?? 0`; call `createTracker({ name: creature.name, current: hp, max: hp, creatureId: creature.id, ...overrides })`.

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/dashboard/document.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add package.json package-lock.json vitest.config.ts src/test/setup.ts src/dashboard/types.ts src/dashboard/document.ts src/dashboard/document.test.ts
git commit -m "feat: add dashboard document model and test tooling" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 2: Rust JSON Persistence Commands

**Files:**
- Modify: `src-tauri/src/lib.rs`
- Create: `src-tauri/src/storage.rs`
- Test: `src-tauri/src/storage.rs` (`#[cfg(test)]` module)

**Interfaces:**
- Consumes: the `AppDocument` JSON shape from Task 1.
- Produces:
  - Tauri commands `load_app_data(app: tauri::AppHandle) -> Result<LoadOutcome, String>` and `save_app_data(app: tauri::AppHandle, document: AppDocument) -> Result<(), String>`
  - `LoadOutcome` serializes as `{"status":"ok","document":...}`, `{"status":"empty"}`, or `{"status":"error","message":"..."}`.
  - File name: `app-data.json` in the Tauri app data directory.

- [ ] **Step 1: Write the failing Rust tests**

Create `src-tauri/src/storage.rs` with the structs and stub functions below, then add tests using uniquely named directories under `std::env::temp_dir()` and cleaning them up at the end:

```rust
#[test]
fn missing_file_is_empty() {
    let dir = test_dir("missing");
    assert_eq!(load_from_path(&dir.join("app-data.json")), LoadOutcome::Empty);
}

#[test]
fn saves_and_loads_round_trip() {
    let dir = test_dir("roundtrip");
    let path = dir.join("app-data.json");
    let doc = sample_document();
    save_to_path(&path, &doc).unwrap();
    assert_eq!(load_from_path(&path), LoadOutcome::Ok { document: doc });
}

#[test]
fn malformed_json_is_backed_up_and_errors() {
    let dir = test_dir("malformed");
    let path = dir.join("app-data.json");
    std::fs::write(&path, b"{not valid json").unwrap();
    let outcome = load_from_path(&path);
    assert!(matches!(outcome, LoadOutcome::Error { .. }));
    assert!(!path.exists());
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
}

#[test]
fn unsupported_schema_version_is_backed_up_and_errors() {
    let dir = test_dir("version");
    let path = dir.join("app-data.json");
    let mut value = serde_json::to_value(sample_document()).unwrap();
    value["schemaVersion"] = serde_json::json!(2);
    std::fs::write(&path, serde_json::to_vec(&value).unwrap()).unwrap();
    let outcome = load_from_path(&path);
    assert!(matches!(outcome, LoadOutcome::Error { .. }));
    assert!(!path.exists());
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
}

#[test]
fn save_replaces_existing_document() {
    let dir = test_dir("replace");
    let path = dir.join("app-data.json");
    save_to_path(&path, &sample_document()).unwrap();
    let mut changed = sample_document();
    changed.session.trackers[0].current = -3.0;
    save_to_path(&path, &changed).unwrap();
    assert_eq!(load_from_path(&path), LoadOutcome::Ok { document: changed });
}
```

The test module also defines `sample_document()` with one table, one creature, one timer, one tracker, and one entry in every session list. `LoadOutcome` and `AppDocument` must derive `PartialEq` for these assertions.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `$cargo = "$env:USERPROFILE\.cargo\bin\cargo.exe"; & $cargo test --manifest-path src-tauri\Cargo.toml storage::tests`
Expected: FAIL because the functions are unimplemented or missing.

- [ ] **Step 3: Implement the storage module**

In `src-tauri/src/storage.rs`:
- Define `AppDocument`, `Library`, `Session`, `RandomTable`, `RandomTableEntry`, `Creature`, `CreatureField`, `HealthTracker`, `Timer`, `TimerStatus`, `RollResult`, and `LoadOutcome`. Use `#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]` and `#[serde(rename_all = "camelCase")]` on every struct/enum that maps to the TypeScript shape. Use `u32` for `schema_version`, `u64` for milliseconds/timestamps, `f64` for weights/health numbers, `Option<T>` for optional fields, and `HashMap<String, RollResult>` for `table_results`. Use explicit `#[serde(rename = "ok" | "empty" | "error")]` on `LoadOutcome` variants to match the TS contract.
- `load_from_path(path)`: missing file -> `LoadOutcome::Empty`. Read + `serde_json::from_slice::<AppDocument>`; on parse failure or `schema_version != 1`, rename the file to `app-data.backup-<unix_millis>.json` in the same directory (append `-1`, `-2` on collision) and return `LoadOutcome::Error { message }` with the backup file name in the message. Success -> `LoadOutcome::Ok { document }`.
- `save_to_path(path, document)`: create parent directories, serialize with `serde_json::to_vec_pretty`, write to `app-data.json.tmp` in the same directory, then `std::fs::rename` over `app-data.json`. Map I/O errors to `String`.
- In `lib.rs`: add `mod storage;`, remove `greet`, import `tauri::Manager`, and register `load_app_data` and `save_app_data` in `tauri::generate_handler![]`. Resolve the path with `app.path().app_data_dir()?.join("app-data.json")`.

- [ ] **Step 4: Run tests and update the Cargo check**

Run: `$cargo = "$env:USERPROFILE\.cargo\bin\cargo.exe"; & $cargo test --manifest-path src-tauri\Cargo.toml storage::tests; & $cargo check --manifest-path src-tauri\Cargo.toml`
Expected: PASS and zero warnings from the changed code.

- [ ] **Step 5: Commit**

```powershell
git add src-tauri/src/lib.rs src-tauri/src/storage.rs
git commit -m "feat: add versioned JSON persistence commands" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 3: Pure Domain Logic and Search Providers

**Files:**
- Create: `src/dashboard/weightedRoll.ts`
- Create: `src/dashboard/timerMath.ts`
- Create: `src/dashboard/search.ts`
- Create: `src/features/timers/search.ts`
- Create: `src/features/health/search.ts`
- Create: `src/features/tables/search.ts`
- Create: `src/features/creatures/search.ts`
- Test: `src/dashboard/weightedRoll.test.ts`, `src/dashboard/timerMath.test.ts`, `src/dashboard/search.test.ts`

**Interfaces:**
- Consumes: types/factories from Task 1.
- Produces:
  - `pickWeightedEntry<T extends { weight: number }>(entries: readonly T[], random?: () => number): T | null`
  - `ADJUST_STEP_MS = 10_000`
  - `timerRemainingMs(timer: Timer, now: number): number`
  - `formatDuration(ms: number): string`
  - `durationFromParts(minutes: string, seconds: string): number | null`
  - Types `SearchKind`, `SearchResult`, `SearchQuery`
  - `parseSearchQuery(raw: string): SearchQuery`
  - `matchesAllTokens(tokens: readonly string[], fields: readonly (string | undefined)[]): boolean`
  - `rankSearchResults(results: readonly SearchResult[]): SearchResult[]`
  - `searchTables(document, query): SearchResult[]`, `searchCreatures(...)`, `searchTimers(...)`, `searchTrackers(...)`

- [ ] **Step 1: Write the failing tests**

`weightedRoll.test.ts` assertions:
- Weights `[1, 3]`, deterministic random `0` and `0.249` pick entry A; `0.25` and `0.999` pick entry B.
- Zero-weight entries are skipped; all-zero/empty entries return `null`.

`timerMath.test.ts` assertions:
- `timerRemainingMs` uses `endsAt - now` for running timers, clamps to `0`, and uses `remainingMs` for idle/paused/finished timers.
- `formatDuration(0) === "00:00"`, `formatDuration(59_600) === "01:00"`, `formatDuration(61_000) === "01:01"`, `formatDuration(3_661_000) === "1:01:01"`.
- `durationFromParts("1", "30") === 90_000`; `("", "30") === 30_000`; `("1", "") === 60_000`; `("0", "0") === null`; `("1", "60") === null`; `("-1", "5") === null`; `("x", "5") === null`.
- `ADJUST_STEP_MS === 10_000`.

`search.test.ts` assertions:
- `parseSearchQuery("  Goblin  Cave ")` -> tokens `["goblin", "cave"]`; empty/whitespace -> empty tokens.
- `matchesAllTokens(["goblin", "cave"], ["Goblin", undefined, "Cave dweller"])` is true; a missing token is false; empty tokens are false.
- `rankSearchResults` puts `nameMatch: true` before `nameMatch: false`, then sorts by case-insensitive title, then kind order `table`, `creature`, `timer`, `tracker`.
- Table provider: matches name, description, tags, and entry text; `nameMatch` is true only when all tokens appear in the name; subtitle is description or `"N entries"`.
- Creature provider: matches name, system, tags, field labels/values, and notes; subtitle is system or `"Creature"`.
- Timer provider: matches active timer names only; subtitle is `formatDuration(timerRemainingMs(timer, Date.now()))`.
- Tracker provider: matches active tracker name, `poolLabel`, and note; subtitle is `"<current> / <max> <poolLabel>"`.
- Empty query returns `[]` from every provider.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/dashboard/weightedRoll.test.ts src/dashboard/timerMath.test.ts src/dashboard/search.test.ts`
Expected: FAIL because the modules do not exist.

- [ ] **Step 3: Implement the modules**

- `weightedRoll.ts`: sum positive finite weights, return `null` when total is `0`; compute `target = random() * total`, walk entries subtracting weights from `target`, and return the first entry where `target < weight`.
- `timerMath.ts`: `timerRemainingMs` returns `Math.max(0, timer.endsAt! - now)` for running timers with `endsAt`, else `Math.max(0, timer.remainingMs)`. `formatDuration` uses `Math.ceil(ms / 1000)`, formats `H:MM:SS` when total seconds >= 3600, else `MM:SS`. `durationFromParts` trims, treats empty as `0`, accepts only digit strings, requires seconds `<= 59` and total `> 0`, returns milliseconds else `null`.
- `search.ts`: define result/query types. `SearchResult` is `{ kind: "table" | "creature" | "timer" | "tracker"; id: string; title: string; subtitle: string; nameMatch: boolean }`. Matching is case-insensitive substring matching of every token against joined fields.
- Feature search providers: read only from `document.library` for tables/creatures, and `document.session.timers`/`trackers` for active items. Return `[]` when query tokens are empty. Set `nameMatch` only when every token is in the item name.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/dashboard/weightedRoll.test.ts src/dashboard/timerMath.test.ts src/dashboard/search.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/dashboard/weightedRoll.ts src/dashboard/timerMath.ts src/dashboard/search.ts src/dashboard/weightedRoll.test.ts src/dashboard/timerMath.test.ts src/dashboard/search.test.ts src/features/timers/search.ts src/features/health/search.ts src/features/tables/search.ts src/features/creatures/search.ts
git commit -m "feat: add weighted rolls, timer math, and search providers" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 4: Dashboard Reducer

**Files:**
- Create: `src/dashboard/reducer.ts`
- Test: `src/dashboard/reducer.test.ts`

**Interfaces:**
- Consumes: `AppDocument`, entity types/factories from Task 1.
- Produces:
  - `export type DashboardAction` with this exact union:
    ```ts
    export type DashboardAction =
      | { type: "HYDRATE"; document: AppDocument }
      | { type: "ADD_TABLE"; table: RandomTable }
      | { type: "UPDATE_TABLE"; table: RandomTable }
      | { type: "DELETE_TABLE"; id: string }
      | { type: "ADD_CREATURE"; creature: Creature }
      | { type: "UPDATE_CREATURE"; creature: Creature }
      | { type: "DELETE_CREATURE"; id: string }
      | { type: "ADD_ACTIVE_TABLE"; tableId: string }
      | { type: "REMOVE_ACTIVE_TABLE"; tableId: string }
      | { type: "SET_TABLE_RESULT"; tableId: string; result: RollResult }
      | { type: "OPEN_CREATURE_TAB"; creatureId: string }
      | { type: "SELECT_CREATURE_TAB"; creatureId: string }
      | { type: "TOGGLE_CREATURE_DRAWER" }
      | { type: "CLOSE_CREATURE_TAB"; creatureId: string }
      | { type: "ADD_TRACKER"; tracker: HealthTracker }
      | { type: "UPDATE_TRACKER"; tracker: HealthTracker }
      | { type: "ADJUST_TRACKER"; id: string; delta: number }
      | { type: "RESET_TRACKER"; id: string }
      | { type: "REMOVE_TRACKER"; id: string }
      | { type: "ADD_TIMER"; timer: Timer }
      | { type: "UPDATE_TIMER"; timer: Timer }
      | { type: "START_TIMER"; id: string; now: number }
      | { type: "PAUSE_TIMER"; id: string; now: number }
      | { type: "RESET_TIMER"; id: string }
      | { type: "ADJUST_TIMER"; id: string; deltaMs: number }
      | { type: "TOGGLE_TIMER_MUTED"; id: string }
      | { type: "TICK_TIMERS"; now: number }
      | { type: "REMOVE_TIMER"; id: string };
    ```
  - `dashboardReducer(state: AppDocument, action: DashboardAction): AppDocument`

- [ ] **Step 1: Write the failing reducer tests**

Cover these exact cases in `src/dashboard/reducer.test.ts`:

- Table lifecycle: `ADD_TABLE` appends; `UPDATE_TABLE` replaces by id; `DELETE_TABLE` removes the library table, removes its active id, and deletes its `tableResults` key. `ADD_ACTIVE_TABLE` ignores missing tables and does not duplicate existing ids. `SET_TABLE_RESULT` stores the latest result only for active tables.
- Creature tabs: `OPEN_CREATURE_TAB` adds and selects a tab and expands the drawer; reopening an existing tab only selects/expands it. `SELECT_CREATURE_TAB` selects and expands. `TOGGLE_CREATURE_DRAWER` flips only when tabs exist. `CLOSE_CREATURE_TAB` on the active middle tab selects the next tab; closing the last tab sets active to `null` and collapsed. `DELETE_CREATURE` closes its tab, removes the creature, and sets `creatureId: undefined` on linked trackers while leaving the trackers in place.
- Trackers: `ADD_TRACKER` always appends (two trackers with the same name or creatureId both remain). `ADJUST_TRACKER` adds the signed delta without clamping (damage is negative, healing positive), including negative results. `RESET_TRACKER` sets `current = max`. `UPDATE_TRACKER` replaces by id; `REMOVE_TRACKER` removes only that tracker.
- Timers: `START_TIMER` from idle/paused sets `running` and `endsAt = now + remainingMs`; starting a running timer returns the same state reference. `PAUSE_TIMER` stores the remaining time at `now`, or finishes at zero. `RESET_TIMER` returns to idle with `remainingMs = durationMs`. `ADJUST_TIMER` clamps to `[0, durationMs]`, sets `finished` at zero, and ignores running/finished timers. `TICK_TIMERS` returns the exact same state reference when no running timer has ended; when a timer ends it sets `remainingMs = 0`, `status = "finished"`, `endsAt = undefined`. `UPDATE_TIMER` with a changed duration resets to idle with the new duration; with the same duration it preserves the existing timing state. `TOGGLE_TIMER_MUTED` flips the flag. `REMOVE_TIMER` removes only that timer.
- `HYDRATE` returns the supplied document.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/dashboard/reducer.test.ts`
Expected: FAIL because `./reducer` does not exist.

- [ ] **Step 3: Implement the reducer**

Implement `dashboardReducer` with pure immutable updates. Return the original `state` when an action changes nothing (missing id, duplicate active table, no finished timers on tick, etc.). Table result deletion must create a new `tableResults` object. Closing/deleting a creature tab uses the removed tab's index to pick `remaining[Math.min(index, remaining.length - 1)]` when it was active. Clearing a tracker's creature link sets `creatureId: undefined`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/dashboard/reducer.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/dashboard/reducer.ts src/dashboard/reducer.test.ts
git commit -m "feat: add dashboard state reducer" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 5: Storage Adapter, Dashboard Context, and Test Helpers

**Files:**
- Create: `src/dashboard/storage.ts`
- Create: `src/dashboard/DashboardContext.tsx`
- Create: `src/test/memoryStorage.ts`
- Create: `src/test/renderWithDashboard.tsx`
- Test: `src/dashboard/DashboardContext.test.tsx`

**Interfaces:**
- Consumes: `AppDocument`, `dashboardReducer`, `createEmptyDocument`.
- Produces:
  - `LoadResult = { status: "ok"; document: AppDocument } | { status: "empty" } | { status: "error"; message: string }`
  - `StorageAdapter { load(): Promise<LoadResult>; save(document: AppDocument): Promise<void> }`
  - `tauriStorage: StorageAdapter`
  - `SAVE_DEBOUNCE_MS = 300`
  - `DashboardProvider({ storage?, children })`, `useDashboard()`
  - `DashboardContextValue { document, loaded, loadError, dispatch, now }`
  - Test helpers `createMemoryStorage(initial?: AppDocument | LoadResult): MemoryStorage` with `saves: AppDocument[]`, and `renderWithDashboard(ui, initial?)` with `storage`, `readDocument()`, and the RTL render result.

- [ ] **Step 1: Write the failing provider tests**

Create `src/dashboard/DashboardContext.test.tsx` using a small probe component calling `useDashboard()`:
- Loads a saved document from storage and exposes it after load.
- Hydration alone does not call `save`. After a mutation, saves once after the debounce with the new document. Two mutations within the debounce window save once.
- A storage load result `{ status: "error", message: "Backup created" }` still renders children, exposes `loaded: true`, and exposes `loadError: "Backup created"`.
- A running timer that has not finished does not trigger a save when the provider tick runs; a timer that finishes triggers a save. Use `vi.useFakeTimers()` or wait past `SAVE_DEBOUNCE_MS`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/dashboard/DashboardContext.test.tsx`
Expected: FAIL because the context module does not exist.

- [ ] **Step 3: Implement the adapter, provider, and helpers**

- `storage.ts`: `tauriStorage.load` invokes `load_app_data`; `tauriStorage.save` invokes `save_app_data` with `{ document }`.
- `DashboardContext.tsx`: create context and provider. Initial state is `createEmptyDocument()`, `loaded: false`, `loadError: null`, `now: Date.now()`. On mount, call `storage.load()`: `ok` -> `HYDRATE`; `empty` -> `HYDRATE` empty document; `error` -> set `loadError` and hydrate empty. Set `loaded: true` after hydration. Skip the first post-load save with a ref so hydration does not write. Debounce later document changes by `SAVE_DEBOUNCE_MS`. Track the pending save so a `pagehide` listener and Tauri's `onCloseRequested` (guarded by `"__TAURI_INTERNALS__" in window`) can flush before close; `destroy()` the window after flushing. While any timer is running, update `now` and dispatch `TICK_TIMERS` every 250ms; the reducer returns the same state when nothing finishes, so no save runs per tick. Only render save effects after `loaded` is true.
- Test helpers: `createMemoryStorage` records saves and returns the configured load result. `renderWithDashboard` wraps UI in `DashboardProvider` plus hidden probes `data-testid="document-probe"` and `data-testid="load-error-probe"`; `readDocument()` parses the document probe JSON.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/dashboard/DashboardContext.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/dashboard/storage.ts src/dashboard/DashboardContext.tsx src/dashboard/DashboardContext.test.tsx src/test/memoryStorage.ts src/test/renderWithDashboard.tsx
git commit -m "feat: add dashboard provider and persistence adapter" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 6: Timers Feature and Modal Primitive

**Files:**
- Create: `src/components/Modal.tsx`
- Create: `src/features/timers/chime.ts`
- Create: `src/features/timers/TimerEditor.tsx`
- Create: `src/features/timers/TimerSidebarPanel.tsx`
- Create: `src/features/timers/TimerStrip.tsx`
- Test: `src/features/timers/Timers.test.tsx`

**Interfaces:**
- Consumes: `useDashboard`, reducer timer actions, `timerMath` helpers, `createTimer`.
- Produces:
  - `Modal({ title, onClose, children })`
  - `playChime(): void`
  - `TimerStrip()`, `TimerSidebarPanel({ onClose })`, `TimerEditor({ timer?, onClose })`

- [ ] **Step 1: Write the failing timer tests**

Create `src/features/timers/Timers.test.tsx` using `renderWithDashboard`:
- Sidebar form: enter `Timer name`, `Minutes`, `Seconds`; click `Add timer`. Assert the new timer appears in the strip and the form clears for another timer.
- Strip controls: given an idle 30-second timer, click Start/Pause/Reset and observe status changes; `+10s` / `-10s` adjust the displayed time while paused/idle and are disabled while running/finished; Remove removes the timer.
- Create and edit validation: empty name or zero duration shows an error and does not dispatch; editing a timer's duration resets it to idle.
- Finished state: ticking past the end shows `Done` and keeps the timer removable. Mute toggles `Muted` state.
- Accessibility check: the dialog has `role="dialog"`, `aria-modal="true"`, and a Close dialog button; Escape closes it.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/features/timers/Timers.test.tsx`
Expected: FAIL because the feature files do not exist.

- [ ] **Step 3: Implement the primitives and timer UI**

- `Modal.tsx`: fixed overlay containing `<div role="dialog" aria-modal="true" aria-label={title}>`, an `<h2>` title, a Close dialog button, and children. Listen for Escape to call `onClose`. Use `src/components/Modal.tsx` for all feature editors.
- `chime.ts`: guard when `AudioContext` is unavailable; play one short sine tone for about 0.15 seconds; swallow audio errors.
- `TimerSidebarPanel`: inline form with labels `Timer name`, `Minutes`, `Seconds` and button `Add timer`. Parse with `durationFromParts`. Validate non-empty name and valid duration; on submit dispatch `ADD_TIMER` with `createTimer({ name, durationMs })` and clear the form. Show an inline validation message.
- `TimerEditor`: modal form with `Timer name`, `Minutes`, `Seconds`, and a `Muted` checkbox. Create uses `ADD_TIMER`; edit uses `UPDATE_TIMER` (reducer resets when duration changes). Show validation errors and close on save.
- `TimerStrip`: `<section aria-label="Timers">`. Header has `+ Timer` opening `TimerEditor`. Each timer root element has `id={`item-${timer.id}`}` and shows its name, `formatDuration(timer.status === "running" ? timerRemainingMs(timer, now) : timer.remainingMs)`, a `Done` badge when finished, and controls: Start/Pause, Reset, `-10s`, `+10s` (disabled unless idle/paused), Edit, Mute/Unmute, and Remove. Compare the previous status map with `useEffect` and call `playChime()` once when an unmuted timer transitions from `running` to `finished`; do not chime on initial load. Show an empty hint when there are no timers.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/features/timers/Timers.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/components/Modal.tsx src/features/timers
git commit -m "feat: add timer feature and modal" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 7: Health Tracker Feature

**Files:**
- Create: `src/features/health/TrackerEditor.tsx`
- Create: `src/features/health/TrackerCard.tsx`
- Create: `src/features/health/HealthSidebarPanel.tsx`
- Create: `src/features/health/HealthPanel.tsx`
- Test: `src/features/health/Health.test.tsx`

**Interfaces:**
- Consumes: `useDashboard`, reducer tracker/tab actions, `createTracker`, `Modal`.
- Produces:
  - `HealthPanel()`, `HealthSidebarPanel({ onClose })`, `TrackerEditor({ tracker?, onClose })`

- [ ] **Step 1: Write the failing health tests**

Create `src/features/health/Health.test.tsx` using `renderWithDashboard`:
- Sidebar quick form: enter `Tracker name` and `Max HP`; click `Add tracker`. Assert a tracker appears with current equal to max and default `HP` label.
- Tracker controls: Damage applies `-step`, Heal applies `+step`; Reset sets current to max; direct editing the current input accepts values below zero without clamping; with max `0` the bar width is `0%`. Read the stored tracker from `readDocument()` to prove values are not clamped.
- Edit modal: change name, pool label, current, max, step, note; save updates the card. Reject empty name, negative max, or step `<= 0`.
- Creature link: when the linked creature exists, show `Open stat block` and dispatch `OPEN_CREATURE_TAB`; when the creature is absent, do not show it.
- Remove removes only that tracker and allows two trackers with the same name.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/features/health/Health.test.tsx`
Expected: FAIL because the health feature files do not exist.

- [ ] **Step 3: Implement the health UI**

- `TrackerCard`: root element has `id={`item-${tracker.id}`}` and shows name, `current / max poolLabel`, a progress bar with width `max > 0 ? clamp(current / max, 0, 1) * 100 : 0%`, and buttons Damage/Heal (`aria-label` includes the tracker name and step), Reset, Edit, and Remove. The direct current input (`aria-label="Current <poolLabel> for <name>"`) dispatches `UPDATE_TRACKER` on valid numeric change. Show `Open stat block` only when `creatureId` resolves to a library creature.
- `TrackerEditor`: modal form for Name, Pool label, Current, Max, Step, and Note. Validation: non-empty name, finite max `>= 0`, finite step `> 0`, finite current. Dispatch `ADD_TRACKER` or `UPDATE_TRACKER`.
- `HealthSidebarPanel`: inline quick form with `Tracker name` and `Max HP`, plus `Add tracker`. Default `poolLabel` is `HP`, current equals max, step is 1. Reject empty name or negative max.
- `HealthPanel`: `<aside aria-label="Health trackers">` with heading, `+ Tracker` button opening `TrackerEditor`, cards in order, and an empty hint.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/features/health/Health.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/features/health
git commit -m "feat: add health tracker feature" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 8: Random Tables Feature and Confirm Dialog

**Files:**
- Create: `src/components/ConfirmDialog.tsx`
- Create: `src/features/tables/TableEditor.tsx`
- Create: `src/features/tables/TableSidebarPanel.tsx`
- Create: `src/features/tables/TableTiles.tsx`
- Test: `src/features/tables/Tables.test.tsx`

**Interfaces:**
- Consumes: `useDashboard`, reducer table actions, `createRandomTable`, `pickWeightedEntry`, `Modal`.
- Produces:
  - `ConfirmDialog({ title, message, confirmLabel?, onConfirm, onCancel })`
  - `TableTiles()`, `TableSidebarPanel({ onClose })`, `TableEditor({ table?, onClose })`

- [ ] **Step 1: Write the failing table tests**

Create `src/features/tables/Tables.test.tsx` using `renderWithDashboard`:
- Create table: open `New table`, fill `Table name`, `Table description`, `Tags, comma separated`, add two entries with texts and weights, save. Assert the table appears in the sidebar list and stored tags are trimmed and split.
- Editor validation: empty name, no entries, empty entry text, or weight `<= 0` shows an error and does not save.
- Add and roll: click `Add <table> to main panel` (accessible label); tile appears. Mock `Math.random` to `0`; click the Roll button; assert the expected first entry text appears. Click again with `0.999`; assert the last entry appears. Removing the tile leaves the library entry.
- Duplicate add: adding an already active table does not create a second tile; the sidebar button shows `Active`.
- Delete confirmation: click Delete, cancel keeps the table; confirm deletes it, removes its active tile and result, and leaves other tables intact.
- Edit: changing a table name updates an existing active tile.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/features/tables/Tables.test.tsx`
Expected: FAIL because the table feature files do not exist.

- [ ] **Step 3: Implement the confirm dialog and table UI**

- `ConfirmDialog`: wraps `Modal`, shows the message, Cancel, and `confirmLabel` (default `Delete`) buttons.
- `TableEditor`: modal fields `Table name`, `Table description`, `Tags, comma separated`; entries each have `Entry text`, `Entry weight`, and `Remove entry`; `Add entry` appends a blank entry with weight 1. Save validates and dispatches `ADD_TABLE` or `UPDATE_TABLE`; trim text, require finite positive weight, keep only non-empty tags.
- `TableSidebarPanel`: lists all library tables with `New table`, `Add <name> to main panel` (disabled and labeled `Active` when active), `Edit <name>`, and `Delete <name>` (opens `ConfirmDialog`, dispatches `DELETE_TABLE`). Show an empty hint.
- `TableTiles`: `<section aria-label="Random tables">`. Render active tiles in `activeTableIds` order. Each tile shows name, description when present, latest result (`tableResults[id]?.text`), a Roll/Roll again button, and a remove button (`aria-label="Remove table <name>"`). Roll uses `pickWeightedEntry(table.entries)` and dispatches `SET_TABLE_RESULT` with `{ entryId, text, rolledAt: Date.now() }`. Empty hint when no active tiles.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/features/tables/Tables.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/components/ConfirmDialog.tsx src/features/tables
git commit -m "feat: add random table feature" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 9: Creature Library and Stat Block Drawer

**Files:**
- Create: `src/features/creatures/CreatureStatBlock.tsx`
- Create: `src/features/creatures/CreatureDrawer.tsx`
- Create: `src/features/creatures/CreatureEditor.tsx`
- Create: `src/features/creatures/CreatureSidebarPanel.tsx`
- Test: `src/features/creatures/Creatures.test.tsx`

**Interfaces:**
- Consumes: `useDashboard`, reducer creature/tab/tracker actions, `createCreature`, `createTrackerFromCreature`, `Modal`, `ConfirmDialog`.
- Produces:
  - `CreatureDrawer()`, `CreatureStatBlock({ creature, onEdit })`, `CreatureSidebarPanel({ onClose })`, `CreatureEditor({ creature?, onClose })`

- [ ] **Step 1: Write the failing creature tests**

Create `src/features/creatures/Creatures.test.tsx` using `renderWithDashboard`:
- Create creature: fill `Creature name`, `Game system`, `Creature tags, comma separated`, optional `Max HP`, add two freeform fields using `Field label`, `Field value`, fill `Notes`, save. Assert stored fields keep order and tags are parsed.
- Editor validation: empty name or negative/non-numeric max HP shows an error and does not save. Fields with empty labels are ignored.
- Open and switch tabs: click `Open <name> stat block`; drawer appears with a tab, field labels/values, notes, Edit, and Track HP. Open a second creature; both tabs exist, the new tab is active. Clicking an inactive tab switches; clicking the active tab collapses the content panel while the tab bar stays visible; clicking it again expands.
- Close tab: closing the active tab selects the remaining tab; closing the last tab hides the drawer.
- Track HP: with a creature that has max HP 9, click `Track HP` twice. Assert two separate trackers exist, each linked to the creature with current/max `9`. With no max HP, the tracker has current/max `0`. This repeats the no-deduplication behavior.
- Delete: Delete asks for confirmation, removes the creature, closes its tab, and clears the `creatureId` link on existing trackers without deleting them.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/features/creatures/Creatures.test.tsx`
Expected: FAIL because the creature feature files do not exist.

- [ ] **Step 3: Implement the creature UI**

- `CreatureEditor`: modal fields `Creature name`, `Game system`, `Creature tags, comma separated`, `Max HP` (optional non-negative finite number), dynamic fields (`Field label`, `Field value`, `Add field`, `Remove field`), and `Notes` textarea. Save dispatches `ADD_CREATURE` or `UPDATE_CREATURE`. Trim labels/values, ignore empty-label fields, parse tags into trimmed non-empty strings.
- `CreatureSidebarPanel`: lists creatures with `New creature`, `Open <name> stat block`, `Edit <name>`, and `Delete <name>` (with `ConfirmDialog`). Empty hint when none exist.
- `CreatureStatBlock`: shows name heading, system and tags when present, max HP label when present, ordered fields, notes, an `Edit` button calling `onEdit(creature)`, and `Track HP` which always dispatches `ADD_TRACKER` with `createTrackerFromCreature(creature)`.
- `CreatureDrawer`: resolve `openCreatureIds` to library creatures and return `null` when none resolve. Otherwise render `<section aria-label="Creature stat blocks">`, a `role="tablist"` bar of tab buttons (`role="tab"`, `aria-selected`) plus sibling close buttons (`aria-label="Close <name>"`). Clicking the active tab dispatches `TOGGLE_CREATURE_DRAWER`; clicking another dispatches `SELECT_CREATURE_TAB`. Render the active `CreatureStatBlock` only when `statBlockDrawerExpanded` is true. Omit ids that no longer resolve to creatures. Opening Edit from the stat block opens `CreatureEditor`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/features/creatures/Creatures.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/features/creatures
git commit -m "feat: add creature stat blocks and drawer" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 10: Feature Registry, Sidebar Search, Shell, and App Integration

**Files:**
- Create: `src/dashboard/featureRegistry.tsx`
- Create: `src/dashboard/Sidebar.tsx`
- Create: `src/dashboard/DashboardShell.tsx`
- Modify: `src/App.tsx`
- Modify: `src/App.css`
- Test: `src/dashboard/DashboardShell.test.tsx`

**Interfaces:**
- Consumes: all feature panels, search providers, `useDashboard`, `rankSearchResults`, `parseSearchQuery`.
- Produces:
  - `FeatureId = "timers" | "health" | "tables" | "creatures"`, `ZoneId = "top" | "main" | "right" | "drawer"`
  - `FeatureDefinition { id, label, description, zone, search, SidebarPanel, ZonePanel }`
  - `FEATURE_REGISTRY`, `getFeature(id)`
  - `Sidebar()`, `DashboardShell()`
  - `App` renders `DashboardProvider` + `DashboardShell` with `./App.css`.

- [ ] **Step 1: Write the failing integration tests**

Create `src/dashboard/DashboardShell.test.tsx` using `renderWithDashboard(<DashboardShell />, initialDocument)`:
- Empty state: sidebar shows the search box and four feature menu buttons (Timer, Health Tracker, Random Table, Creature); top, main, right, and sidebar empty hints are visible. No drawer is rendered when no creature tabs are open.
- Search actions: typing a table name shows a grouped result; clicking adds its tile to the main panel. Typing a creature name and clicking opens its stat-block tab. Searching an active timer or tracker result reveals/highlights that item without changing data. Clearing with Escape hides results. Whitespace-only queries show no results.
- Add/remove across zones: add a timer from the sidebar form (top strip), a tracker from the sidebar form (right panel), a table from the sidebar table list (main panel), and open a creature tab from the creature list (bottom drawer). Remove each active item and assert it disappears. Removing a tile/tab leaves the library entry available in the sidebar.
- Persistence flow: render with a `memoryStorage` loaded document containing entries in all zones; assert all zones populate. Make a change and wait for `storage.saves` to contain the updated document.
- Window close/layout: assert the shell DOM has the sidebar, top, main, right, and drawer zones in order. `DashboardShell` renders `Loading...` while `loaded` is false (use a storage `load()` promise that stays pending to observe it) and shows `role="alert"` for a storage error while remaining interactive.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/dashboard/DashboardShell.test.tsx`
Expected: FAIL because the registry, sidebar, and shell do not exist, and `App.tsx` still renders the scaffold demo.

- [ ] **Step 3: Implement the registry, sidebar, shell, and styles**

- `featureRegistry.tsx`: declare the four features with sidebar labels `Timer`, `Health Tracker`, `Random Table`, `Creature`, their descriptions, zones (`timers -> top`, `tables -> main`, `health -> right`, `creatures -> drawer`), `search` providers from the feature `search.ts` files, `SidebarPanel` components, and `ZonePanel` components. Export `getFeature(id)` that throws on an unknown id.
- `Sidebar.tsx`: `<aside aria-label="Dashboard sidebar">` with a search input (`aria-label="Search tables, creatures, and active items"`), Escape clearing, and results grouped by feature label in registry order. Clicking table/creature results dispatches `ADD_ACTIVE_TABLE` / `OPEN_CREATURE_TAB`; clicking timer/tracker results calls `revealItem(id)` which scrolls the element with `id={`item-${id}`}` into view and adds a `flash` class for one second, then removes it. Below search, render the feature menu buttons from `FEATURE_REGISTRY`; selecting one opens that feature's `SidebarPanel` inline in the sidebar (with a Close panel button). Clicking the same feature button again closes the panel.
- `DashboardShell.tsx`: if not loaded, render `<div className="app-loading">Loading...</div>`. Otherwise render the shell grid: sidebar, workspace with a load-error alert (`role="alert"`) when `loadError` is set, top zone, middle row containing main and right zones, and drawer zone. Render zones by filtering `FEATURE_REGISTRY` on zone; each `ZonePanel` gets a stable wrapper with `className={`zone zone--${zone}`}` and maps its contents inside. Active timer/tracker roots already expose `id={`item-${id}`}` for search reveal.
- `App.tsx`: replace the Tauri/Vite scaffold demo with `<DashboardProvider><DashboardShell /></DashboardProvider>` and keep `import "./App.css"`. Remove scaffold logo/greet logic.
- `App.css`: replace scaffold styles with a compact responsive dashboard grid. Use CSS variables for light/dark via `prefers-color-scheme`, fixed sidebar ~240px, right panel ~300px, top strip, card/tile styling, `overflow: auto` for panels and drawer, focus-visible outlines, `flash` highlight animation, and minimum sizes matching the 960x640 window floor. Ensure the tab bar remains visible when the drawer content is collapsed.

- [ ] **Step 4: Run tests and build**

Run: `npx vitest run src/dashboard/DashboardShell.test.tsx; npm run build`
Expected: PASS and a clean TypeScript/Vite build.

- [ ] **Step 5: Commit**

```powershell
git add src/dashboard/featureRegistry.tsx src/dashboard/Sidebar.tsx src/dashboard/DashboardShell.tsx src/dashboard/DashboardShell.test.tsx src/App.tsx src/App.css
git commit -m "feat: wire dashboard shell, sidebar, search, and styles" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 11: Window Config, README, and Final Verification

**Files:**
- Modify: `src-tauri/tauri.conf.json`
- Modify: `README.md`

**Interfaces:**
- Consumes: the finished app.
- Produces: final desktop window settings and usage documentation.

- [ ] **Step 1: Update the Tauri window and README**

In `src-tauri/tauri.conf.json`, set the main window to `width: 1280`, `height: 800`, `minWidth: 960`, `minHeight: 640`, and keep the title `GM Dashboard`.

Update `README.md` with: app purpose, feature list, prerequisites (Node, Rust, Tauri prerequisites), `npm install`, `npm run tauri dev`, `npm test`, `npm run build`, `npm run tauri build`, and where app data is saved (`app-data.json` in the Tauri app data directory, with `app-data.backup-*.json` for rejected files).

- [ ] **Step 2: Run the full verification suite**

Run:
```powershell
npm test
npm run build
$cargo = "$env:USERPROFILE\.cargo\bin\cargo.exe"
& $cargo test --manifest-path src-tauri\Cargo.toml
& $cargo check --manifest-path src-tauri\Cargo.toml
```
Expected: all Vitest tests pass, TypeScript and Vite build succeed, all Rust tests pass, and `cargo check` succeeds with no warnings from changed files.

Then run a no-bundle desktop build if the Tauri CLI is available:
```powershell
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
npm run tauri build -- --debug --no-bundle
```
Expected: exits `0` and produces `src-tauri\target\debug\gm-dashboard.exe`. If local Windows bundler prerequisites stop the command, record the exact error and confirm `npm run build` plus `cargo check` succeeded.

- [ ] **Step 3: Commit**

```powershell
git add src-tauri/tauri.conf.json README.md
git commit -m "chore: configure desktop window and document usage" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
