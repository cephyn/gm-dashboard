# GM Dashboard Design

Date: 2026-12-14
Status: Draft for approval

## Intent and why

A game master (GM) runs tabletop role-playing games. During live play, the GM needs fast access to a few tools: countdown timers, hit-point trackers, random tables, and creature stat blocks. Switching between separate apps and notes slows the table.

The GM wants one local desktop dashboard. Before play, the GM prepares random tables and creature entries. During play, the GM adds and removes tools from active zones on one screen. The app must stay system neutral. It must not assume one game's rules, statistics, or death rules.

## Goals

- Provide one local desktop window with fixed, predictable zones for active tools.
- Let the GM add and remove active tools with one action.
- Support timers, health trackers, customizable random tables, creature stat blocks, and search.
- Let the GM create and manage library entries for random tables and creatures.
- Keep all player-facing data in neutral, user-defined shapes.
- Preserve active session state and library data across app restarts.
- Keep live-play controls fast and visible.

## Non-goals for the first version

- Import or export of external creature or table libraries. Formats are not defined yet.
- Runtime plugins or user-installed feature modules.
- Rules automation, dice-expression parsing, initiative order, maps, or character sheets.
- Drag-and-drop layout editing, resizing, or multiple saved layouts.
- Multi-user, network, or cloud sync.
- Stopwatches, repeating timers, or full roll history and undo.
- Mobile or touch-first layouts.

## Anti-goals

- Tying data to one RPG system.
- Hardcoding system-specific fields such as fixed attributes or death-at-zero rules.
- Losing active timers, trackers, or open tabs when the app reloads.
- Hiding common live-play actions behind deep menus.

## Constraints

- Use the existing Tauri v2, React 19, TypeScript, and Vite scaffold.
- The app is local-first and works offline.
- Windows is the primary development platform.
- External library formats are unknown. Keep the internal models independent from any future import format.
- The app must remain usable with mouse and keyboard at the table.

## Approaches considered

1. **Panel framework first (chosen).** Build a small shared core first: zone layout, feature registry, active-panel state, search, and local persistence. Each feature is a self-contained module. This matches the add/remove workflow. Search and persistence work the same way for every feature. The cost is shared plumbing before features work.
2. **One feature first (rejected).** Build random tables end to end, then add other features and extract shared behavior later. This shows progress sooner, but layout, search, and persistence would need rework.
3. **Runtime plugin system (deferred).** Load features and game-system libraries from external manifests at runtime. This gives the strongest extensibility, but validation, versioning, and security add too much work for the first version.

The first version uses approach 1. The feature registry stays internal. Future library adapters can map external formats into the internal models without changing the dashboard core.

## Screen layout

```text
+----------------------------------------------------------------------+
| Timers: [ Round Timer  04:12  Pause  Reset  X ]  [ + Timer ]         |
+---------------+----------------------------------+-------------------+
| [ Search... ] | Main panel                       | Health            |
|               | +-------------+ +-------------+  | [ + Tracker ]     |
| Add to        | | Loot Table  | | Weather     |  | Goblin            |
| dashboard     | | [ Roll ]    | | [ Roll ]    |  | 7 / 12  [-][+]    |
| + Timer       | | Result text | | Result text |  | Ogre              |
| + Tracker     | +-------------+ +-------------+  | 21 / 21 [-][+]    |
| + Table       |                                  |                   |
| + Creature    |                                  |                   |
+---------------+----------------------------------+-------------------+
| [ Goblin x ] [ Ogre x ]                                              |
| Goblin  |  HP 12  |  AC 15  |  Speed 30   [Edit] [Track HP]          |
+----------------------------------------------------------------------+
```

- **Left sidebar:** Global search box and the "Add to dashboard" feature menu. The menu lists Timer, Health Tracker, Random Table, and Creature. Each entry opens a compact picker or create form for that feature.
- **Top strip:** Active timers, shown as compact controls in a row. A direct add button is always present.
- **Main panel:** Active random-table tiles in a responsive grid. Each tile contains a table name, a roll button, and the latest result.
- **Right panel:** Active health trackers in a vertical list. Each tracker card has its own controls. A direct add button is always present.
- **Bottom drawer:** Open creature stat blocks. A tab bar stays visible when at least one stat block is open. The drawer is hidden when no stat blocks are open.

The window defaults to a larger size than the scaffold (about 1280 by 800) with a minimum size that keeps all zones usable, about 960 by 640.

## Core behavior

### Adding and removing active tools

- The sidebar feature menu and per-zone add buttons add tools to their fixed zones.
- The sidebar picker for random tables and creatures also provides Create, Edit, and Delete actions for library entries.
- Every active timer, table tile, health tracker, and stat-block tab has an explicit Remove or Close control.
- Removing a table tile or stat-block tab does not delete the library entry. Removing a timer or health tracker deletes that active session item.
- Library-backed active items are unique: one tile per table and one stat-block tab per creature. Adding one again focuses or highlights the existing item.
- Timers and health trackers are session instances with no uniqueness rule. The GM can create several trackers for the same creature, or several timers with the same name.
- Deleting a table or creature from the library also removes any active tile or tab that refers to it. The app asks for confirmation first.
- No zone is draggable or resizable in the first version.

### Search

- One search box sits at the top of the left sidebar.
- Search covers random tables, creatures, active timers, and active health trackers.
- Matching uses case-insensitive token matching across names and relevant content. Name matches rank first. Fuzzy matching is not required.
- Results are grouped by type.
- Selecting a table adds its tile to the main panel or focuses the existing tile.
- Selecting a creature opens its stat block in the bottom drawer or focuses the existing tab.
- Selecting an active timer or tracker highlights that item in its zone.
- An empty query hides results. Escape clears the query.

### Timers

- Timers are countdowns with a name and a duration in minutes and seconds.
- Each timer supports Start, Pause, Reset, and Remove.
- The GM can adjust the remaining time by a small step while the timer is paused or idle.
- When a timer reaches zero, it shows a clear finished state and plays a short chime. The chime can be muted per timer.
- Running timers store an absolute end time. The display calculates the remaining time from the clock, so it stays accurate after a reload.
- Timers do not encode game rounds or turns. Any such meaning comes from the timer name.

### Health trackers

- A tracker has a name, a pool label (default `HP`), a current value, a maximum value, a damage/heal step (default 1), an optional note, and an optional link to a creature.
- Quick controls apply damage or healing by the tracker's step value. The step is stored on the tracker and is editable in the tracker edit form. The current value is also directly editable.
- Reset sets the current value to the maximum value.
- The app does not force rules such as death at zero. Current value can be negative. The visual bar clamps only for display.
- A tracker can be created blank from the sidebar or the right panel, or from a creature stat block with "Track HP".
- "Track HP" always creates a new tracker. It seeds the name and maximum value from the creature, or uses zero values that the GM can edit when the creature has no maximum HP. Multiple trackers for the same creature are allowed.
- A creature link is an origin record, not a live binding. Renaming a creature or changing its maximum HP does not change existing trackers. While the linked creature exists, the tracker shows an action to open its stat block. Deleting the creature clears the link and leaves the tracker unchanged.
- Removing a tracker removes it from the active session. It does not affect the creature library entry.

### Random tables

- The GM creates, edits, and deletes tables in the library.
- A table has a name, an optional description, optional tags, and a list of entries. Each entry has text and a positive numeric weight, default 1.
- A roll selects one entry with probability proportional to its weight. The implementation uses a pure weighted-selection function and an injectable random source for tests.
- The first version has no dice-expression parser.
- Validation requires a non-empty name and at least one entry with non-empty text and a positive weight.
- An active table tile shows the table name and a Roll button. After a roll, the tile shows the latest result and a Roll again action. The latest result per active tile is saved in session state.
- Removing a tile does not delete the table.

### Creature stat blocks

- The GM creates, edits, and deletes creatures in the library.
- A creature has a name, optional system name, optional tags, optional maximum HP, an ordered list of freeform label/value fields, and optional notes.
- The freeform fields make the model system neutral. The app does not ship fixed attributes.
- Searching or picking a creature opens its stat block as a tab in the bottom drawer.
- Each tab shows the creature name. Opening an already open creature focuses its tab.
- Clicking the active tab collapses or expands the drawer content. The tab bar remains visible so the GM can show it again easily. The close control removes the tab.
- The stat block shows all fields and notes, plus Edit and Track HP actions.
- A creature without a maximum HP still supports Track HP. The created tracker opens with editable values instead of a seeded maximum.
- Deleting a creature closes any open tab for it.

## Architecture

### Feature registry and shared core

- A small core owns the fixed zones, active-panel state, persistence, and search aggregation.
- Each feature module declares metadata in an internal feature registry: feature ID, display name, supported zone, sidebar action, and search provider.
- Feature modules own their UI, validation, and pure domain logic. They do not talk to Tauri storage directly.
- Search and the sidebar menu read from the registry. Adding a future feature should not require editing every zone.
- Shared application state uses a React reducer and context. Add a separate state library only if the implementation plan shows a concrete need.
- Feature files live under `src/features/<feature>`. Shared dashboard code lives under `src/dashboard` or `src/core`.

### Persistence

- The app saves one versioned JSON document in the Tauri app data directory.
- Two Rust commands handle storage: load the document and save the document. Rust uses Serde for the type and `serde_json` for serialization.
- Save uses an atomic write: write a temporary file, then replace the data file.
- The document contains `schemaVersion`, library data (tables and creatures), and session state (timers, active table tile IDs and latest results, trackers, open creature tabs, active tab, and drawer visibility).
- React saves after state changes with a short debounce and flushes pending saves when the window closes.
- If the file is missing, the app starts with empty data and clear empty states. If parsing fails, the app keeps the bad file under a backup name, starts empty, and shows a non-blocking error message.
- The app accepts only `schemaVersion: 1`. A missing or other version is treated as unsupported: keep the original file under a backup name, start empty, and show a non-blocking error. Add explicit migrations only when a later schema exists, so a newer file is never silently overwritten as version 1.
- No external library import or export exists in the first version. The internal types stay separate so adapters can be added later.

### Data shapes

These are shape sketches, not final field names.

```ts
type RandomTable = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  entries: { id: string; text: string; weight: number }[];
};

type Creature = {
  id: string;
  name: string;
  system?: string;
  tags: string[];
  maxHp?: number;
  fields: { id: string; label: string; value: string }[];
  notes: string;
};

type HealthTracker = {
  id: string;
  name: string;
  poolLabel: string;
  current: number;
  max: number;
  step: number;
  note: string;
  creatureId?: string;
};

type Timer = {
  id: string;
  name: string;
  durationMs: number;
  remainingMs: number;
  status: "idle" | "running" | "paused" | "finished";
  endsAt?: number;
  muted: boolean;
};

type AppDocument = {
  schemaVersion: 1;
  library: { tables: RandomTable[]; creatures: Creature[] };
  session: {
    timers: Timer[];
    activeTableIds: string[];
    tableResults: Record<string, { entryId: string; text: string; rolledAt: number }>;
    trackers: HealthTracker[];
    openCreatureIds: string[];
    activeCreatureTabId: string | null;
    statBlockDrawerExpanded: boolean;
  };
};
```

## Design calls

- The app uses one versioned JSON file instead of a database or an extra store plugin.
- The first version has no external plugins. The feature registry stays internal.
- The layout uses fixed zones. Drag-and-drop and resizing are out of scope.
- Random tables use weighted entries. There is no dice parser.
- Creatures use arbitrary fields and notes. The app assumes no fixed rule set.
- Health values can go below zero. The app applies no death or wound rules.
- Timers are countdowns only. They persist with absolute end times.
- Search uses simple case-insensitive text matching. It has no fuzzy syntax.
- The first run starts empty, with clear empty-state actions. It ships no sample records.
- Bottom tabs hold creature stat blocks. Table results stay in their main-panel tiles.
- External library formats wait until real examples exist.
- Tables and creature stat-block tabs are unique active items. Timers and health trackers are unlimited session instances.
- The damage/heal step lives on each health tracker and is saved with it.
- Creature links on trackers are origin records only. They do not sync later creature edits or block creature deletion.
- "Track HP" always creates a new tracker so the GM can track several creatures of the same kind.
- Only `schemaVersion: 1` loads. Unsupported files are backed up and never overwritten automatically.

## Left to the implementation plan

- Component tree and file layout.
- Final TypeScript and Rust types with exact field names.
- Form layouts and modal versus inline editing choices.
- Visual styling, spacing, and color variables.
- Test tooling and the focused test list for weighted selection, timer math, health updates, search, and state persistence.
- The future import adapter interface, once real library formats arrive.
