# CSV Import Design

Date: 2026-12-14
Status: Approved

## Intent and why

A GM prepares random tables and creature entries outside the dashboard. Today the GM must re-enter that data by hand. CSV upload lets the GM populate the shared library from existing spreadsheet files without changing how live play works.

One CSV file creates one random table or one named creature library. The filename supplies the name. The GM can upload several files at once and can re-upload a file to update existing data.

## Goals

- Upload one or more `.csv` files into the random table library.
- Upload one or more `.csv` files into named creature libraries.
- Use the filename without `.csv` as the table name or creature library name.
- Ask the GM to Replace or Append when an imported name already exists.
- Keep existing tables, creatures, workspaces, active tiles, open stat-block tabs, and tracker links consistent after import.
- Keep existing app data files valid with no required migration.
- Keep the feature local and offline, with no new dependency or Tauri permission.

## Non-goals

- CSV export.
- Excel workbooks, JSON, or other file formats.
- A column-mapping screen, delimiter choice, or manual column preview.
- Watch folders, drag-and-drop uploads, or a Tauri native file dialog.
- Renaming, deleting, merging, or filtering named creature libraries.
- Matching appended creatures by name to update them in place.
- Dice expressions or roll-range conversion. The `weight` column sets entry weight only.
- Importing table descriptions or tags.
- Rules-specific creature columns.

## Anti-goals

- Lose existing library entries on a bad upload.
- Leave closed-tab or tracker-link cleanup incomplete after a creature library replace.
- Break loading of existing schema version 2 documents.
- Make a filename collision overwrite data without asking.

## Constraints

- Use the existing Tauri v2, React 19, TypeScript, and Vite stack.
- Use a browser `<input type="file">` in the webview. Do not add a Tauri dialog plugin or permission.
- Keep the app document at `schemaVersion: 2`. Add optional fields only.
- Keep the single shared library model and workspace cleanup rules.
- Keep the CSV parser and import mappers pure and independent of React.

## Approaches considered

1. **Browser file input + small TypeScript CSV parser (chosen).** The React panels read selected files with the browser File API. A pure RFC 4180 parser handles quoted fields, escaped quotes, embedded newlines, and BOM. Import mappers turn rows into table entries or creatures. Reducer actions apply the result and clean workspace state. This needs no new package or permission and tests directly in Vitest.
2. **Tauri file dialog + Rust importer (rejected).** A native picker is familiar, but the importer needs a new plugin, capability changes, Rust CSV code, and duplicated validation. It adds more surface than this local file size needs.
3. **Browser file input + Papa Parse dependency (rejected).** A library reduces parser edge-case work, but adds a runtime dependency and bundle size for a small comma-separated format. A focused parser with tests covers the required cases.

## CSV formats

All files are UTF-8 text with optional UTF-8 BOM. Commas separate fields. Double quotes wrap fields that contain commas, quotes, or line breaks. Two double quotes inside a quoted field represent one quote.

### Random table CSV

The filename without `.csv` is the table name. For example, `Forest Encounters.csv` creates or updates `Forest Encounters`.

Supported layouts:

- Header row with a text column and optional weight column:
  ```csv
  text,weight
  Goblin,2
  Wolf,1
  ```
- Single column with no header. Each non-empty row is one entry with weight `1`:
  ```csv
  Goblin
  Wolf
  ```
- Two columns with no header: text and weight:
  ```csv
  Goblin,2
  Wolf,1
  ```

Header rules:

- Text headers: `text`, `entry`, `result`, or `value`. Match case-insensitively.
- Weight header: `weight`. Match case-insensitively.
- A header row can also put a weight column first. Extra columns are ignored when the row is recognized as a header.
- A row is a header when it contains a recognized header and is not a single text-plus-numeric-weight data pair. For example, `result,1` is data; `text,weight` is a header.
- Headerless files use at most two columns. Extra columns are an error.

Entry rules:

- Skip completely blank rows.
- Trim entry text. Entry text is required on every non-blank row.
- An empty weight cell uses `1`.
- A weight must be a positive finite number.
- The file must produce at least one entry.
- Errors name the file and CSV row number.

### Creature CSV

The first non-blank row is the header row. The filename without `.csv` is the creature library name. For example, `Monsters.csv` creates or updates the `Monsters` creature library.

Example:

```csv
name,system,tags,maxHp,notes,AC,Speed
Goblin,Generic,"goblinoid, forest",9,Sneaky,15,30 ft
Ogre,Generic,giant,59,Slow,11,40 ft
```

Reserved columns:

- `name`: required. Aliases: `creature`, `creature name`.
- `system`: optional. Aliases: `game system`.
- `tags`: optional. Aliases: `tag`. Split on commas or semicolons. Trim and drop empty tags.
- `maxHp`: optional. Aliases: `max hp`, `hp`, `hit points`. Must be a non-negative finite number when present.
- `notes`: optional. Alias: `note`.

Matching ignores case, spaces, underscores, and hyphens inside header names.

Every other non-empty header becomes one freeform creature field. The original trimmed header is the field label. The cell value is the field value. Preserve column order and omit fields with an empty value.

Header and row rules:

- A `name` column is required.
- Duplicate reserved columns are an error.
- Ignore empty header cells when every row in that column is empty. Report an error when an empty header column contains a value.
- Skip completely blank rows.
- Trim all values. A creature name is required on every non-blank row.
- Each row becomes one creature with new IDs for the creature and each field.
- The file must produce at least one creature.
- Errors name the file and CSV row number.

## Import behavior

### File selection

- `TableSidebarPanel` and `CreatureSidebarPanel` each get an `Import CSV` button beside their create action.
- The hidden file input accepts multiple files and uses `.csv,text/csv`.
- Clear the input value after handling so the GM can upload the same file again.
- Reject non-`.csv` files and filenames that give an empty name after removing `.csv`.
- Reject two selected files that derive the same name, ignoring case.
- Read and validate every selected file before changing the document. If any file fails, show its error in the panel and import nothing.
- Show a short status message after a successful import. Clear old status and errors when a new selection starts.

### Name collisions

Match names case-insensitively.

- A table collides with the first existing table whose trimmed name matches the filename name.
- A creature library collides when at least one existing creature has a matching trimmed `library` value.
- When any selected file collides, show one modal for the batch. List each conflicting name and a select with `Replace` and `Append`. Default to `Replace`. The modal has `Cancel` and `Import` actions. Cancel imports nothing.
- Files without collisions import as new items after the GM confirms the modal.

### Table replace and append

- **Replace** keeps the existing table ID, name, description, tags, and active tiles in every workspace. It replaces the entries with imported entries that have new IDs. It clears the latest roll result for that table in every workspace so an old result cannot point at a removed entry.
- **Append** keeps the existing table ID, metadata, active tiles, latest results, and entries. It appends the imported entries after existing entries.
- A new table has the filename name, no description, no tags, and the imported entries.

### Creature library replace and append

- **Replace** removes every existing creature in the matching library. It applies the existing creature-delete cleanup in every workspace: close open tabs, fix the active tab and drawer state, and clear tracker links. It then adds the imported creatures to the library.
- **Append** keeps existing creatures and adds the imported creatures.
- Reuse the existing library name spelling on a case-insensitive match.
- Creatures in other libraries and creatures without a library do not change.

## Creature library model and UI

Add an optional `library` string to `Creature`. A library is the set of creatures with the same trimmed `library` value. Do not add a separate library entity. A library exists while at least one creature uses its name.

- Persist `library` as an optional field. Existing creatures without it stay valid.
- Keep `schemaVersion: 2`. Update the Rust `Creature` struct with a defaulted optional field and `skip_serializing_if` when none.
- Add an optional `Creature library` input to `CreatureEditor`. Offer existing library names with a `datalist`. Trim the value and store nothing when blank.
- In `CreatureSidebarPanel`, group creatures under library headings when at least one creature has a library. Show named libraries in first-appearance order, then `No library` for unassigned creatures. Keep the current flat list when no creature has a library. Include the group count in the heading.
- Show the library in the stat block when present.
- Include the library in creature search text. Use the library as the search subtitle when `system` is empty.

## Architecture and touchpoints

- `src/dashboard/csv.ts`: shared CSV parser and filename name helper.
- `src/features/tables/csvImport.ts`: pure table CSV mapper.
- `src/features/creatures/csvImport.ts`: pure creature CSV mapper.
- `src/components/`: shared CSV file-picker control and collision modal used by both sidebar panels.
- `src/dashboard/types.ts`: add `Creature.library`.
- `src/dashboard/reducer.ts`: add bulk import actions. Apply create, replace, and append in one state update. Clean table results and workspace creature state where required.
- `src/features/tables/TableSidebarPanel.tsx`: upload flow, error and status text, collision choices.
- `src/features/creatures/CreatureSidebarPanel.tsx`: upload flow, grouped library list, collision choices.
- `src/features/creatures/CreatureEditor.tsx`: optional library field and existing-name suggestions.
- `src/features/creatures/CreatureStatBlock.tsx` and `search.ts`: display and search the library.
- `src-tauri/src/storage.rs`: optional `library` field and serialization tests.
- `README.md`: describe CSV upload and both column layouts.

## Design calls

- One CSV maps to one table or one creature library. The filename supplies the name.
- Creature libraries are derived from the optional `Creature.library` label, not a separate top-level collection.
- The parser is local TypeScript code with no runtime dependency.
- File selection uses a browser file input in the Tauri webview.
- A batch is atomic on validation errors: one bad file blocks all files in that selection.
- Collision choices appear once per batch with one choice per conflicting name.
- Table replace keeps active tiles and clears latest results. Append keeps both.
- Creature library replace cleans open tabs and tracker links through existing workspace cleanup.
- Manual creatures can use a library through an optional editor field.
- `schemaVersion` stays `2` because the data change is an optional field.

## Tests and verification

- Parser tests: quoted commas, escaped quotes, embedded newlines, CRLF, BOM, blank lines, and unclosed quotes.
- Table mapper tests: all three layouts, reordered header columns, blank rows, default weight, invalid weights, empty text, and filename errors.
- Creature mapper tests: reserved columns, aliases, extra fields in order, empty field values, tags, max HP validation, missing name column, duplicate reserved columns, and filename library.
- Reducer tests: create, replace, and append for tables and creature libraries; preserved IDs and metadata; cleared table results; active tiles kept; tabs and tracker links cleaned on library replace; case-insensitive matches.
- UI tests: file selection, conflict modal Replace and Append, cancel, error display, status message, grouped creature sidebar, manual library field, stat block and search library display.
- Storage tests: `Creature.library` round-trip; existing JSON without `library` loads; version 2 remains valid.
- Run targeted Vitest files, then `npm test`, `npm run build`, and `cargo test` under `src-tauri`.

## Left to the implementation plan

- Exact component props and file names for the shared picker and modal.
- Exact reducer action payload shapes and helper functions.
- Dialog markup, labels, CSS classes, and sidebar spacing.
- Final test file placement and fixture details.
