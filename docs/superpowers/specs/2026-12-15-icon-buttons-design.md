# Icon Buttons Design

Date: 2026-12-15
Status: Approved

## Intent and why

The live play screen is crowded with small text buttons. The GM needs to scan timers, health trackers, random tables, and creature stat blocks quickly during a session. Replacing common action labels with familiar icons reduces visual noise while keeping actions easy to identify.

## Approach

Add the `lucide-react` icon library and one shared `IconButton` component. Lucide supplies consistent, recognizable icons for all actions. A shared component enforces the same size, spacing, tooltip, and accessible name on every icon-only button. Inline SVG avoids a dependency, but it requires maintaining custom paths for about twenty icons. Text-only symbols such as arrows and plus signs are already inconsistent and do not scale across actions.

The shared component renders a native button with:

- A 16px Lucide icon marked `aria-hidden`.
- An `aria-label` that names the action for assistive technology.
- A `title` tooltip that shows the action on hover.
- A compact square style, with an optional danger tone for destructive actions.

## Icon map

- Shared: `X` closes a dialog, panel, tab, or active table tile. `Trash2` deletes library data or removes a card.
- Workspace: `FilePlus` creates a blank workspace, `Save` saves a copy, `Pencil` renames, and `Trash2` deletes.
- Timers: `Play` and `Pause` start and pause. `RotateCcw` resets. `Minus` and `Plus` adjust incremental timers. `ChevronsDown` and `ChevronsUp` adjust all members of a timer group. `VolumeX` and `Volume2` mute and unmute. `Pencil` edits. `Trash2` removes. `Plus` adds a timer.
- Health: `HeartMinus` damages, `HeartPlus` heals, `RotateCcw` resets, `Pencil` edits, `Trash2` removes, `BookOpen` opens a linked stat block, and `Plus` adds a tracker.
- Random tables: `Dices` rolls or rolls again. `X` removes an active tile. `Plus` adds a library table to the main panel. `Check` marks an active table as disabled. `Pencil` edits and `Trash2` deletes. `Plus` creates a table, `Upload` imports CSV, and `Download` downloads the CSV template. `Plus` and `Trash2` add and remove editor entries.
- Creatures: `Plus` creates a creature, `Upload` imports CSV, and `Download` downloads the CSV template. `BookOpen` opens a stat block, `Pencil` edits, and `Trash2` deletes. `X` closes a stat block tab. `Plus` and `Trash2` add and remove editor fields. `HeartPlus` tracks HP from a stat block.

## Text labels kept

- Feature navigation buttons keep their label and description because they are menu entries, not compact actions.
- Search results keep their text.
- Dialog actions keep text: `Cancel`, `Delete`, `Import`, `Save`, `Rename`.
- Sidebar form submit buttons keep text: `Add timer` and `Add tracker`.
- Clock timer adjustment buttons keep `-1m` and `+1m` because an icon cannot show the one-minute step.

## Behavior and accessibility

- Every icon-only button has a non-empty accessible name and a matching tooltip.
- Toggle actions change the icon and label with state: `Start` and `Pause`, `Mute` and `Unmute`.
- Existing accessible names stay unchanged where they are already clear, such as `Decrease all`, `Open stat block`, and `Edit Goblin`.
- Actions, disabled states, dispatch logic, and data behavior do not change.

## Non-goals

- No layout, zone, panel, or workspace model changes.
- No changes to forms, validation, import parsing, or persistence.
- No icon-only confirmation dialogs.
- No custom icon design or animated icons.

## Touchpoints

- `package.json` and `package-lock.json`: add `lucide-react`.
- `src/components/IconButton.tsx`: shared icon button.
- `src/App.css`: compact icon button styles.
- `src/components/*`: modal close, CSV import, and dialog touchpoints.
- `src/dashboard/WorkspaceBar.tsx`: workspace icon actions.
- `src/features/timers/*`, `src/features/health/*`, `src/features/tables/*`, `src/features/creatures/*`: icon button replacements.
- Relevant test files: update label queries that change and add focused tests for icon-only accessible names and tooltips.

## Tests

- Assert icon-only action buttons have the expected accessible name and tooltip.
- Assert toggle actions switch between start/pause and mute/unmute names.
- Assert existing action behavior still passes through the icon buttons.
- Assert dialog and sidebar form submit buttons still show their text labels.
