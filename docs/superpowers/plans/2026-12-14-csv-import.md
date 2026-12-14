# CSV Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the GM upload CSV files to create or update random tables and named creature libraries.

**Architecture:** A shared TypeScript RFC 4180 parser feeds two pure feature mappers. Reducer batch actions apply create, replace, and append operations with workspace cleanup. The sidebar panels use a shared browser file picker and conflict modal. Named creature libraries are derived from an optional `Creature.library` string.

**Tech Stack:** Tauri v2, React 19, TypeScript, Vite, Vitest, Rust/Serde.

**Spec:** `docs/superpowers/specs/2026-12-14-csv-import-design.md`

## Global Constraints

- Use no new npm package.
- Add no Tauri dialog plugin or capability permission.
- Keep `schemaVersion: 2`; `Creature.library` is optional.
- Parse UTF-8 with optional BOM, commas, quoted fields, escaped quotes, and embedded newlines.
- The filename without `.csv` names the table or creature library.
- Match names case-insensitively.
- Validate every selected file before importing. One error blocks the entire selection.
- Ask Replace or Append before changing an existing table or creature library.
- Table replace keeps active tiles and clears that table's latest result in every workspace.
- Creature library replace cleans open tabs and tracker links in every workspace.
- Run commands from `C:\AppDev\gm-dashboard`.

## Review Focus

- CSV fields with commas, quotes, or line breaks, plus BOM/CRLF input: they must parse without shifting columns or losing text.
- Re-uploading a file and selecting duplicate names in one batch: input must reset and duplicate names must be rejected without importing.
- One invalid file in a multi-file selection: the whole batch must stop with an error.
- Replacing a creature library referenced by an inactive workspace: tabs and tracker links must clear in every workspace.
- Replacing an active table: active tiles must remain, but stale roll results must clear in every workspace.

---

### Task 1: Shared CSV parser and filename helper

**Files:**
- Create: `src/dashboard/csv.ts`
- Test: `src/dashboard/csv.test.ts`

**Interfaces:**
- Produces: `type CsvRecord = { row: number; cells: string[] }`
- Produces: `parseCsv(text: string): CsvRecord[]`
- Produces: `nameFromCsvFilename(filename: string): string`

- [ ] **Step 1: Write failing tests**

Add tests with these assertions:

```ts
import { describe, expect, it } from "vitest";
import { nameFromCsvFilename, parseCsv } from "./csv";

it("parses BOM, CRLF, quoted commas, escaped quotes, and newlines", () => {
  const text = '\uFEFFtext,weight\r\n"Gold, shiny",2\r\n"Say ""hi""",1\r\n"Line 1\nLine 2",3';
  expect(parseCsv(text)).toEqual([
    { row: 1, cells: ["text", "weight"] },
    { row: 2, cells: ["Gold, shiny", "2"] },
    { row: 3, cells: ['Say "hi"', "1"] },
    { row: 4, cells: ["Line 1\nLine 2", "3"] },
  ]);
});

it("rejects unclosed quotes and invalid filenames", () => {
  expect(() => parseCsv('"open')).toThrow(/unclosed/i);
  expect(nameFromCsvFilename("Forest Encounters.CSV")).toBe("Forest Encounters");
  expect(() => nameFromCsvFilename("loot.txt")).toThrow(/\.csv/i);
  expect(() => nameFromCsvFilename(".csv")).toThrow(/name/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/dashboard/csv.test.ts`
Expected: FAIL because `./csv` does not exist.

- [ ] **Step 3: Implement parser and filename helper**

Rules:
- `row` is 1-based by CSV record, not physical line.
- Strip one leading `\uFEFF`.
- Do not emit an extra record after a final newline. Blank interior rows stay as `{ row, cells: [""] }`.
- Support LF, CRLF, and CR record separators and quoted line breaks.
- Throw `Error("Unclosed quoted field.")` for an unterminated quote.
- `nameFromCsvFilename` rejects names without a `.csv` suffix, removes the suffix case-insensitively, trims, and rejects an empty result.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/dashboard/csv.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/dashboard/csv.ts src/dashboard/csv.test.ts; git commit -m "feat: add CSV parser and filename helper" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`

---

### Task 2: Random table CSV mapper

**Files:**
- Create: `src/features/tables/csvImport.ts`
- Test: `src/features/tables/csvImport.test.ts`

**Interfaces:**
- Consumes: `parseCsv`, `nameFromCsvFilename` from `src/dashboard/csv.ts`
- Produces: `type TableCsvImport = { name: string; entries: RandomTableEntry[] }`
- Produces: `parseTableCsv(filename: string, text: string, nextId?: () => string): TableCsvImport`
- `nextId` defaults to `createId` from `src/dashboard/document.ts`.

- [ ] **Step 1: Write failing tests**

Use a counter for `nextId` and assert:

```ts
const ids = () => `e${++count}`;
expect(parseTableCsv("Forest Encounters.csv", "text,weight\nGoblin,2\nWolf,1", ids)).toEqual({
  name: "Forest Encounters",
  entries: [
    { id: "e1", text: "Goblin", weight: 2 },
    { id: "e2", text: "Wolf", weight: 1 },
  ],
});
```

Also assert:
- Headerless single column `"Goblin\n\nWolf"` gives two entries with weight `1`.
- Headerless `"Goblin,2\nWolf,"` gives weights `2` and `1`.
- Reordered header `"weight,result\n1,\"Gold, shiny\""` maps `result` to text and `weight` to weight.
- `"text,weight\nGoblin,0"` throws `/Bad\.csv.*row 2.*weight/i`.
- `"text,weight\n,1"` throws `/Bad\.csv.*row 2.*text/i`.
- `"text,weight"` throws `/no entries/i`.
- Headerless rows with more than two columns throw an error mentioning the header row.
- Filename errors from Task 1 propagate.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/features/tables/csvImport.test.ts`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement `parseTableCsv`**

Rules:
- Skip rows whose cells are all empty after trim.
- Header aliases are `text`, `entry`, `result`, `value` (text) and `weight` (case-insensitive, trimmed).
- Treat the first non-blank row as a header when it contains a recognized header and is not a data pair of a text alias plus a numeric weight. Extra header columns are ignored. If a header has `weight` but no text alias, use the first non-weight column as text. Require a text column in a header.
- Headerless rows use cell 0 as text, cell 1 as optional weight, and reject more than two cells.
- Trim text. Require non-empty text. Empty weight means `1`; otherwise require a positive finite number.
- Produce at least one entry. Error messages include `${filename}: row ${row}: ` and name the problem.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/features/tables/csvImport.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/features/tables/csvImport.ts src/features/tables/csvImport.test.ts; git commit -m "feat: map table CSV files to entries" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`

---

### Task 3: Creature library field and storage

**Files:**
- Modify: `src/dashboard/types.ts`
- Modify: `src-tauri/src/storage.rs`
- Test: `src-tauri/src/storage.rs` tests

**Interfaces:**
- Produces: optional `Creature.library?: string` in TypeScript and `Creature.library: Option<String>` in Rust.
- Rust field uses `#[serde(default, skip_serializing_if = "Option::is_none")]`.

- [ ] **Step 1: Add failing Rust test and fixture**

Add `library: Some("Monsters".to_string())` to the `sample_document()` creature. Add a test:

```rust
#[test]
fn creature_library_round_trips_and_omits_none() {
    let dir = test_dir("creature-library");
    let path = dir.join("app-data.json");
    let doc = sample_document();
    save_to_path(&path, &doc).unwrap();
    assert_eq!(load_from_path(&path), LoadOutcome::Ok { document: doc });

    let mut json = serde_json::to_value(sample_document()).unwrap();
    json["library"]["creatures"][0]
        .as_object_mut()
        .unwrap()
        .remove("library");
    let no_library: AppDocument = serde_json::from_value(json).unwrap();
    assert_eq!(no_library.library.creatures[0].library, None);
    let value = serde_json::to_value(&no_library).unwrap();
    assert!(value["library"]["creatures"][0].get("library").is_none());
}
```

- [ ] **Step 2: Run Rust storage tests to verify failure**

Run: `cargo test --manifest-path src-tauri/Cargo.toml storage::tests`
Expected: FAIL because `Creature` has no `library` field.

- [ ] **Step 3: Add the optional fields**

Add `library?: string;` to `Creature` in `src/dashboard/types.ts`. Add the Rust field with the Serde attributes above.

- [ ] **Step 4: Run Rust storage tests to verify pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml storage::tests`
Expected: PASS, including existing v1 migration and omitted-optional-field tests.

- [ ] **Step 5: Commit**

Run: `git add src/dashboard/types.ts src-tauri/src/storage.rs; git commit -m "feat: add optional creature library field" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`

---

### Task 4: Creature CSV mapper

**Files:**
- Create: `src/features/creatures/csvImport.ts`
- Test: `src/features/creatures/csvImport.test.ts`

**Interfaces:**
- Consumes: `parseCsv`, `nameFromCsvFilename` from `src/dashboard/csv.ts`
- Produces: `type CreatureCsvImport = { library: string; creatures: Creature[] }`
- Produces: `parseCreatureCsv(filename: string, text: string, nextId?: () => string): CreatureCsvImport`
- `nextId` defaults to `createId` from `src/dashboard/document.ts`. Call it once for the creature, then once per non-empty field in column order.

- [ ] **Step 1: Write failing tests**

Assert:

```ts
const ids = () => `c${++count}`;
expect(
  parseCreatureCsv(
    "Monsters.csv",
    'name,system,tags,maxHp,notes,AC,Speed\nGoblin,Generic,"goblinoid, forest",9,Sneaky,15,30 ft',
    ids,
  ),
).toEqual({
  library: "Monsters",
  creatures: [
    {
      id: "c1",
      name: "Goblin",
      library: "Monsters",
      system: "Generic",
      tags: ["goblinoid", "forest"],
      maxHp: 9,
      notes: "Sneaky",
      fields: [
        { id: "c2", label: "AC", value: "15" },
        { id: "c3", label: "Speed", value: "30 ft" },
      ],
    },
  ],
});
```

Also assert:
- Aliases `Name`, `Game System`, `Tags`, `HP`, `Notes` map to reserved fields; `;` and `,` split tags; blank extra-field values are omitted; original trimmed extra header becomes the field label.
- Missing `name` column throws `/name column/i`.
- `name,maxHp\nGoblin,-1` throws `/Bad\.csv.*row 2.*max/i`.
- Duplicate reserved headers such as `name,hp,max hp` throw `/duplicate/i`.
- An empty header with a value in a row throws `/header/i`; an entirely empty trailing header column is ignored.
- A header with no data rows throws `/no creatures/i`; blank rows are skipped.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/features/creatures/csvImport.test.ts`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement `parseCreatureCsv`**

Rules:
- Skip blank rows. The first non-blank row is required as the header.
- Match reserved headers case-insensitively after removing spaces, underscores, and hyphens. Reserved aliases: `name`/`creature`/`creature name`; `system`/`game system`; `tags`/`tag`; `maxHp`/`max hp`/`hp`/`hit points`; `notes`/`note`.
- Require a name column. Reject duplicate reserved headers.
- Preserve non-reserved header labels in trimmed original form and column order.
- Trim all cells. Require a non-empty name per row. Require `maxHp` to be empty or a non-negative finite number. Empty `system` gives `undefined`; empty notes gives `""`; omit fields with empty values.
- Set `library` on the result and every creature from `nameFromCsvFilename(filename)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/features/creatures/csvImport.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/features/creatures/csvImport.ts src/features/creatures/csvImport.test.ts; git commit -m "feat: map creature CSV files to library creatures" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`

---

### Task 5: Reducer bulk import actions

**Files:**
- Modify: `src/dashboard/reducer.ts`
- Modify: `src/dashboard/reducer.test.ts`

**Interfaces:**
- Produces: `type ImportMode = "create" | "replace" | "append"`
- Produces: `type TableImport = { mode: "create"; table: RandomTable } | { mode: "replace" | "append"; tableId: string; entries: RandomTableEntry[] }`
- Produces: `type CreatureImport = { library: string; creatures: Creature[]; mode: ImportMode }`
- Produces actions: `{ type: "IMPORT_TABLES"; imports: TableImport[] }` and `{ type: "IMPORT_CREATURES"; imports: CreatureImport[] }`

- [ ] **Step 1: Write failing reducer tests**

Add a table import test that asserts:
- `create` appends the new table.
- `append` keeps existing table ID, description, tags, entries, active table IDs, and results, then adds entries.
- `replace` keeps table ID, name, description, tags, and active IDs in every workspace, replaces entries, and removes that table's `tableResults` entry in every workspace. Set up two workspaces to verify both.
- `replace` for a missing table ID returns the same state object.

Add a creature import test that asserts:
- `create` and `append` add creatures under the library, preserve other creatures, and reuse the existing library spelling for case-insensitive matches.
- `replace` removes only matching-library creatures (case-insensitive) and sets imported creatures to the existing library spelling.
- Replace cleans open creature IDs, active tab, drawer state, and tracker `creatureId` links for removed creatures in every workspace. Leave other creatures, other libraries, unassigned creatures, and unrelated trackers unchanged.

Example assertion for the replace path:

```ts
const replaced = dashboardReducer(state, {
  type: "IMPORT_CREATURES",
  imports: [{ library: "MONSTERS", creatures: [ogre], mode: "replace" }],
});
expect(replaced.library.creatures.map((c) => c.id)).toEqual(["unassigned-1", "ogre-1"]);
expect(replaced.library.creatures[1].library).toBe("Monsters");
expect(activeSession(replaced).openCreatureIds).toEqual([]);
expect(activeSession(replaced).trackers[0].creatureId).toBeUndefined();
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/dashboard/reducer.test.ts`
Expected: FAIL because the actions are not handled.

- [ ] **Step 3: Implement reducer actions**

Rules:
- Import `RandomTableEntry` from `./types`.
- Apply imports sequentially in one reducer call. Return the original state for an empty import list or a missing table ID.
- `IMPORT_TABLES` replace/append must preserve table metadata and only replace or append entries.
- `IMPORT_CREATURES` matches existing creatures by trimmed lower-case `library`. Use the first existing trimmed library spelling as canonical. For `replace`, remove matching creatures and apply `removeCreatureFromSession` for each removed ID in every workspace, preserving untouched workspace references. Map imported creatures with `{ ...creature, library: canonicalName }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/dashboard/reducer.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/dashboard/reducer.ts src/dashboard/reducer.test.ts; git commit -m "feat: add bulk table and creature import actions" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`

---

### Task 6: Shared upload controls and table sidebar import

**Files:**
- Create: `src/components/CsvImportButton.tsx`
- Create: `src/components/ImportConflictDialog.tsx`
- Modify: `src/features/tables/TableSidebarPanel.tsx`
- Modify: `src/App.css`
- Test: `src/features/tables/Tables.test.tsx`

**Interfaces:**
- Produces component `CsvImportButton` with props `{ label?: string; inputLabel: string; onFiles: (files: Array<{ filename: string; text: string }>) => void | Promise<void> }`. Default `label` is `"Import CSV"`.
- Produces component `ImportConflictDialog` with props `{ names: string[]; choices: Record<string, "replace" | "append">; onChoiceChange: (name: string, choice: "replace" | "append") => void; onConfirm: () => void; onCancel: () => void }`.
- `ImportConflictDialog` uses `Modal` with title `"Name already exists"`, one `<select aria-label={`${name} action`}>` per name, default `replace`, and `Cancel` and `Import` buttons.

- [ ] **Step 1: Write failing table UI tests**

Use `new File([text], name, { type: "text/csv" })` as the file input value. Add tests that assert:
- Uploading `Loot.csv` (`text,weight\nGold,2`) and `Weather.csv` (`Rain\nSun`) creates two tables named `Loot` and `Weather`, shows status `Imported 2 CSV files.`, and leaves the input value empty.
- Selecting `Bad.csv` (`text,weight\nGoblin,0`) shows an alert containing the filename, row, and weight, and leaves tables unchanged. Include a valid file in the same selection and assert it is not imported.
- Selecting two files that derive the same table name ignoring case shows an alert and imports nothing.
- Uploading `loot.csv` when `Loot` exists opens the `Name already exists` dialog. Cancel changes nothing. Choosing Append keeps the existing result and appends entries. Choosing Replace keeps the table ID and active tile ID, replaces entries, and clears the latest result.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/features/tables/Tables.test.tsx`
Expected: FAIL because the import controls and flow do not exist.

- [ ] **Step 3: Implement shared controls and table import flow**

Rules:
- `CsvImportButton` renders a visible button and a hidden `<input type="file" accept=".csv,text/csv" multiple>` with `aria-label={inputLabel}`. Capture files, set `input.value = ""`, read each file as text (`file.text()` with a `FileReader` fallback), then call `onFiles`.
- `TableSidebarPanel` renders `New table` and `<CsvImportButton inputLabel="Import tables CSV file" />` in `.sidebar-panel__actions`.
- Parse every selected file with `parseTableCsv` (which validates the filename and returns the derived name). Collect all error messages. Reject duplicate derived names ignoring case with `Multiple files use the table name "${name}".`. If any error exists, show it in `role="alert"` and dispatch nothing.
- Collision detection finds the first existing table whose trimmed name matches case-insensitively. If collisions exist, open the conflict dialog with default `replace`; otherwise dispatch creates immediately.
- Confirm mapping: collisions use `{ mode, tableId: existing.id, entries }`; new files use `createRandomTable({ name, entries })` with `mode: "create"`.
- Dispatch one `IMPORT_TABLES` action. Show status `Imported ${n} CSV file(s).` in `role="status"`. Clear old errors/status when a new selection starts.
- Add minimal CSS for `.sidebar-panel__actions` and `.import-status` matching existing spacing and muted text.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/features/tables/Tables.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/components/CsvImportButton.tsx src/components/ImportConflictDialog.tsx src/features/tables/TableSidebarPanel.tsx src/App.css src/features/tables/Tables.test.tsx; git commit -m "feat: upload CSV files into random tables" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`

---

### Task 7: Creature sidebar import, grouping, editor, stat block, and search

**Files:**
- Modify: `src/features/creatures/CreatureSidebarPanel.tsx`
- Modify: `src/features/creatures/CreatureEditor.tsx`
- Modify: `src/features/creatures/CreatureStatBlock.tsx`
- Modify: `src/features/creatures/search.ts`
- Modify: `src/App.css`
- Test: `src/features/creatures/Creatures.test.tsx`
- Test: `src/dashboard/search.test.ts`

**Interfaces:**
- Consumes: `CsvImportButton`, `ImportConflictDialog`, `parseCreatureCsv`, `IMPORT_CREATURES`, `Creature.library`.
- Produces UI copy: input label `"Creature library"`, stat block text `Library: <name>`, group headings `"<name> (<count>)"` and `"No library (<count>)"`.

- [ ] **Step 1: Write failing tests**

Add tests that assert:
- Uploading `Monsters.csv` (`name,system,maxHp,AC\nGoblin,Generic,9,15`) adds a creature with `library: "Monsters"`, shows status `Imported 1 CSV file.`, and shows group heading `Monsters (1)`.
- Uploading `monsters.csv` when `Monsters` exists opens `Name already exists`; Append keeps old creatures and adds new ones; Replace removes old library creatures; Cancel changes nothing.
- Invalid creature CSV shows an alert and changes nothing; one invalid file in a multi-file selection blocks all files.
- With named libraries and unassigned creatures, headings appear in first-appearance order, then `No library (<count>)`. With no named libraries, the flat existing list still renders.
- `New creature` editor includes `Creature library`, offers existing library names in a datalist, trims and saves the value, and clears it when blank.
- Opening a creature with a library shows `Library: Monsters` in the stat block.
- `searchCreatures` matches the library name and uses the library as the subtitle when `system` is empty, while `system` still wins when present.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/features/creatures/Creatures.test.tsx src/dashboard/search.test.ts`
Expected: FAIL because library UI and search behavior do not exist.

- [ ] **Step 3: Implement creature library UI**

Rules:
- Add the same upload/conflict/error/status flow to `CreatureSidebarPanel` using `parseCreatureCsv` and `IMPORT_CREATURES`. Collision detection matches any existing creature `library` case-insensitively. Duplicate batch error: `Multiple files use the creature library "${library}".`.
- Group creatures only when at least one trimmed `library` exists: named groups in first-appearance order, then unassigned under `No library`. Keep headings `"<label> (<count>)"` and group container aria-label `"<label> creatures"`. Reuse the same list item markup and action buttons.
- In `CreatureEditor`, use `useDashboard()` to collect unique existing trimmed library names for a `<datalist>`. Add a `Creature library` input with `list`. Save trimmed value or omit when blank on add and update.
- In `CreatureStatBlock`, render `Library: <name>` when the trimmed library is non-empty.
- In `searchCreatures`, add `creature.library` to searchable text. Subtitle is trimmed `system`, else trimmed `library`, else `"Creature"`.
- Add minimal CSS for `.creature-group` and `.creature-group__heading`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/features/creatures/Creatures.test.tsx src/dashboard/search.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/features/creatures/CreatureSidebarPanel.tsx src/features/creatures/CreatureEditor.tsx src/features/creatures/CreatureStatBlock.tsx src/features/creatures/search.ts src/App.css src/features/creatures/Creatures.test.tsx src/dashboard/search.test.ts; git commit -m "feat: upload CSV creature libraries and display them" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`

---

### Task 8: Documentation and full verification

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Update README**

Add a CSV Import bullet under Features. Add a short `CSV Import` section with the table and creature examples from the spec. State that the filename names the table or creature library and that matching names ask Replace or Append.

- [ ] **Step 2: Run the full verification**

Run:
- `npm test`
- `npm run build`
- `cargo test --manifest-path src-tauri/Cargo.toml`

Expected: all Vitest tests pass, TypeScript and Vite build succeeds, and all Rust tests pass.

- [ ] **Step 3: Commit**

Run: `git add README.md; git commit -m "docs: document CSV import formats" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`
