# Named Workspaces Design

Date: 2026-12-14
Status: Approved

## Intent and why

A game master (GM) prepares different tool setups for different situations. For example, one workspace holds combat tools: timers, health trackers, and a creature stat block. Another holds exploration tools: random tables and a creature drawer. Today the app has one live session, so the GM must rebuild the layout and reopen tools to switch between setups.

A workspace is a named snapshot of the current layout and active tools. The GM configures the dashboard, saves it as a named workspace, and can return to it later. The library of random tables and creatures stays shared across all workspaces. A new blank workspace keeps the library but starts with no active tools.

This lifts the "multiple saved layouts" non-goal from the original design.

## Goals

- Save the current layout and active items as a named workspace.
- Switch between saved workspaces in one action.
- Start a new blank workspace without touching the library.
- Restore active timers, health trackers, table tiles, roll results, and creature tabs, including live values and status.
- Keep the library shared across all workspaces.
- Keep existing autosave behavior and existing v1 data files.

## Non-goals

- Workspace-level library copies, library switching, or import/export.
- Cloud sync or multi-user sharing.
- Workspace templates or built-in starter workspaces.
- Drag-and-drop workspace reordering.
- Per-workspace window geometry or app settings outside the current session data.

## Anti-goals

- Losing the v1 session on upgrade.
- Dropping library entries when a workspace is deleted or switched.
- Leaving dangling table IDs, creature tab IDs, or tracker creature links in inactive workspaces after a library delete.
- Adding a dirty-state or manual save prompt that fights the existing autosave model.

## Constraints

- Use the existing Tauri v2, React 19, TypeScript, and Vite stack.
- Keep one JSON document in the Tauri app data directory with the existing atomic save and backup behavior.
- Keep the library at the document root, outside workspaces.
- Workspace IDs are stable strings; the active workspace is always one of the stored workspaces.
- At least one workspace always exists.

## Approaches considered

1. **Embedded workspaces in one document (chosen).** Extend the document to schemaVersion 2 with a `workspaces` array and an `activeWorkspaceId`. Each workspace holds a full `SessionState`. All session actions route into the active workspace. Rust migrates a v1 file by wrapping its session as the first workspace. The library stays top-level and shared. The cost is Rust type changes and reducer routing. The benefit is one atomic file, existing autosave, and shared cleanup rules across all workspaces.
2. **One file per workspace managed by Rust (rejected).** Keep the library and a workspace index in the main file, and save each session to its own file. This adds Rust commands, index/file consistency rules, and multi-file backup handling for small data.
3. **Live session plus explicit saved snapshots (rejected).** Keep the current `session` field and store saved copies separately. This needs dirty tracking, save dialogs, and warnings on switch, which conflicts with the existing autosave model.

The implementation uses approach 1.

## Data model

```ts
type Workspace = {
  id: string;
  name: string;
  session: SessionState;
};

type AppDocument = {
  schemaVersion: 2;
  library: LibraryState;
  workspaces: Workspace[];
  activeWorkspaceId: string;
};
```

- `SessionState` keeps its current fields: `timers`, `timerGroups`, `panelSizes`, `activeTableIds`, `tableResults`, `trackers`, `openCreatureIds`, `activeCreatureTabId`, and `statBlockDrawerExpanded`.
- A workspace snapshot is a deep copy of the active session. Editing one workspace must never mutate another workspace's session.
- Workspaces have no timestamps. Array order is creation order and drives the picker order.
- Workspace names are trimmed labels. Duplicate names are allowed because IDs select workspaces.

## Persistence and migration

- The Rust storage module uses `SCHEMA_VERSION = 2` and mirrors the TypeScript shape with Serde structs.
- Load reads the JSON as a versioned value:
  - Version 1 deserializes with the existing v1 structs and converts in memory to one workspace: `id: "default"`, `name: "Default"`, `session` equal to the old session, and `activeWorkspaceId: "default"`. The library is unchanged.
  - Version 2 deserializes directly. A v2 document with no workspaces or an `activeWorkspaceId` that does not match a workspace is treated as invalid app data.
  - Malformed JSON or any other version follows the existing backup-and-error path and is never overwritten automatically.
- Migration happens on load. The next save writes version 2. No separate migration file is written.
- A missing file still starts empty: one workspace named `"Default"` with an empty session and an empty library.
- Save writes version 2 with the existing atomic temporary-file replacement.

## Behavior

### Active workspace and autosave

- The app always has one active workspace. All existing session actions apply to that workspace's session.
- Edits autosave with the existing debounce. Switching workspaces only changes `activeWorkspaceId`; each workspace keeps its latest saved session.
- Switching workspaces does not change the library, search index, or sidebar state.

### Create and save

- **New blank** creates a workspace named `"Untitled workspace"` with an empty session: no timers, no trackers, no active tables, no open creature tabs, the drawer closed, and default panel sizes. It keeps the shared library and becomes active.
- **Save as…** opens a name dialog. On confirm, it deep-copies the active session into a new workspace with the entered name and makes that new workspace active. Empty or whitespace-only names are rejected.
- **Rename** opens a dialog prefilled with the active workspace name. Empty or whitespace-only names are rejected.
- **Delete** asks for confirmation. Deleting the active workspace activates the next workspace in the list, or the previous one when the last item is deleted. Delete is disabled when only one workspace exists.

### Library deletes across workspaces

The library is shared, so deleting a library entry cleans every workspace:

- Deleting a random table removes its id from `activeTableIds` and its entry from `tableResults` in every workspace.
- Deleting a creature closes its tab and clears active-tab/drawer state where needed in every workspace, and clears `creatureId` on any tracker that links to it in every workspace.

### Timers

- Only the active workspace runs the tick loop.
- Running timers keep an absolute `endsAt`, so a running timer in an inactive workspace resolves correctly when that workspace becomes active. If its end time passed while inactive, the first tick marks it finished.
- Incremental timer values and groups are restored from the workspace snapshot.
- Switching workspaces never plays the finish chime. This includes timers that finished while their workspace was inactive and saved copies that keep the same timer IDs.
- `TimerStrip` resets its previous-status tracking when `activeWorkspaceId` changes, then records the new workspace's statuses without comparing them to the old workspace's timers. Normal finish chimes inside the active workspace continue to work.

### Sidebar workspace controls

A compact workspace block sits at the top of the left sidebar, above global search:

```text
+---------------------------+
| Workspace                 |
| [ Default            v ]  |
| [ New blank ] [ Save as… ]|
| [ Rename ] [ Delete ]     |
+---------------------------+
| [ Search... ]             |
| ...                       |
```

- A `<select>` lists all workspaces by name in creation order and switches on change.
- The four buttons act on the controls defined above.
- Name dialogs use the existing `Modal` component. Delete uses the existing `ConfirmDialog` component.

## Architecture and touchpoints

- `src/dashboard/types.ts`: add `Workspace`; change `AppDocument` to schemaVersion 2.
- `src/dashboard/document.ts`: extract `createEmptySession()`; add `createWorkspace()` and `DEFAULT_WORKSPACE_NAME`; `createEmptyDocument()` returns one default workspace and its active id. Workspace creation receives its id from a pure helper or action input so reducer tests stay deterministic.
- `src/dashboard/reducer.ts`:
  - Add actions: `SWITCH_WORKSPACE`, `CREATE_WORKSPACE`, `SAVE_WORKSPACE_AS`, `RENAME_WORKSPACE`, `DELETE_WORKSPACE`.
  - Route every existing session action through a helper that updates the active workspace's session.
  - Update `DELETE_TABLE` and `DELETE_CREATURE` to clean every workspace.
- `src/dashboard/DashboardContext.tsx`: compute `hasRunningTimer` from the active workspace's session.
- `src/features/timers/TimerStrip.tsx`: read timers from the active workspace and reset chime status tracking when `activeWorkspaceId` changes.
- `src/dashboard/Sidebar.tsx`: add the workspace controls and dialogs. A small `WorkspaceBar` component under `src/dashboard/` is acceptable.
- `src-tauri/src/storage.rs`: v2 structs, v1 migration on load, v2 validation, updated tests.

## Design calls

- Workspaces are embedded in the single app document; there are no per-workspace files.
- `.workspaces` holds full sessions and `activeWorkspaceId` selects the live one. There is no separate root `session` field.
- Workspace metadata is `id`, `name`, and `session` only. No timestamps.
- The library stays at the document root and is shared everywhere.
- Save-as creates a new workspace from a deep copy and switches to it. Autosave handles updates to the active workspace.
- New blank uses the name `"Untitled workspace"` without prompting, and does not reset panel sizes in other workspaces.
- Delete is blocked for the last workspace; the app never has zero workspaces.
- Duplicate workspace names are allowed.
- v1 data migrates to a single workspace named `"Default"` with id `"default"`.
- v2 documents that break the workspace invariant are backed up and rejected, not repaired.
- Library deletes cascade to every workspace.
- Switching workspaces never chimes; timers that elapsed while inactive show as finished without sound.

## Left to the implementation plan

- Exact component split for the workspace bar and name dialog.
- Dialog form markup, error display, and button labeling.
- CSS classes and visual spacing for the sidebar block.
- Focused test list and file placement for reducer, document migration, Rust storage, and UI flows.
