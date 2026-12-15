# RPG Genre Themes Design

Date: 2026-12-15
Status: Approved

## Intent and why

A GM runs different genres in different workspaces. A fantasy workspace should feel like parchment and serif type. A sci-fi workspace should feel like a cyan terminal. A modern workspace should feel clean and neutral. Today every workspace has the same visual style, so the GM cannot set the mood for the game being run.

Each workspace stores a visual theme. Switching workspaces applies that workspace's theme. The four built-in themes are Default, Fantasy, Sci-fi, and Modern. Each theme has a light and a dark version that follow the system color mode.

## Goals

- Store one theme per workspace and apply it when that workspace is active.
- Offer four built-in themes: Default, Fantasy, Sci-fi, and Modern.
- Support both light and dark variants for every theme through the existing `prefers-color-scheme` behavior.
- Change colors, typography, corner shape, border treatment, and subtle panel detail.
- Keep layout, panel sizes, controls, and all existing behavior unchanged.
- Keep existing v2 app data files valid. A workspace with no stored theme uses Default.
- Copy the active workspace's theme when the GM uses **Save as…**. A new blank workspace starts with Default.

## Non-goals

- No custom theme editor, per-user color pickers, or user-authored themes.
- No app-wide theme separate from workspaces.
- No manual light/dark switch inside the app. Themes still follow the system color mode.
- No additional genres beyond Default, Fantasy, Sci-fi, and Modern.
- No image textures, background art, external web fonts, or animation.
- No changes to workspace layout, drag/resize behavior, forms, CSV import, or timer logic.

## Anti-goals

- Do not break or rewrite existing v2 app data files.
- Do not lose the theme when saving a workspace copy.
- Do not make danger, finished-timer, focus, or flash states hard to read. Themed `--danger`, `--danger-bg`, `--flash-bg`, and `--flash-ring` values must keep clear contrast.
- Do not move controls or change panel sizes when the theme changes.
- Do not add a dependency or fetch fonts from the network.

## Constraints

- Use the existing Tauri v2, React 19, TypeScript, and Vite stack.
- Use system font stacks only. The desktop app must work offline.
- Keep app data at `schemaVersion: 2`. The new workspace `theme` field is optional, so missing values remain valid.
- Keep the Rust storage model in sync with the TypeScript model.
- Apply the theme to the whole dashboard shell, including the sidebar, panels, drawer, and dialogs.
- Use the existing CSS variable approach in `src/App.css`.

## Approaches considered

1. **CSS tokens + typed theme list (chosen).** Add a small TypeScript theme module for theme ids and labels. Store a theme id on each workspace. A `data-theme` attribute on the shell selects CSS token blocks in `src/App.css`. This fits the existing CSS variable system, needs no dependency, and switches instantly. The cost is that adding a new theme needs matching TypeScript, CSS, and Rust enum entries.
2. **TypeScript token registry applied inline (rejected).** Define every color and font in a TypeScript object and set CSS variables on the shell. It makes token maps testable and supports a future custom theme editor. It adds an extra layer and duplicates styling that CSS already owns.
3. **One stylesheet per theme, loaded dynamically (rejected).** Each genre gets a full CSS file with total styling freedom. It needs lazy loading and adds a flash risk during workspace switches.

The implementation uses approach 1.

## Data model and persistence

```ts
export type WorkspaceTheme = "default" | "fantasy" | "sci-fi" | "modern";

export type Workspace = {
  id: string;
  name: string;
  theme?: WorkspaceTheme;
  session: SessionState;
};
```

- `theme` is optional in stored data. A missing value, or an unknown value read by the UI, resolves to `"default"`.
- `createWorkspace` accepts an optional `theme`. It writes the field only when a theme is provided. The default workspace and **New blank** omit it, so they use Default.
- **Save as…** passes the active workspace's `theme` into the new workspace copy.
- The new reducer action `SET_WORKSPACE_THEME` has `{ id: string; theme: WorkspaceTheme }`. It updates only the workspace with that id. It returns the same state for an unknown workspace, an invalid theme id, or when the theme does not change.
- The Theme select dispatches `SET_WORKSPACE_THEME` with the active workspace id.

### Rust storage

- Add `WorkspaceTheme` enum with values `default`, `fantasy`, `sci-fi`, and `modern`.
- Add `theme: Option<WorkspaceTheme>` to the Rust `Workspace` struct with `#[serde(default, skip_serializing_if = "Option::is_none")]`.
- Existing v2 files without `theme` load with `None`. Files with a valid theme round-trip unchanged.
- An invalid theme string fails v2 deserialization and uses the existing backup-and-error path.
- The v1 migration creates a workspace with `theme: None`.
- No schema version bump. Older builds ignore the new field when they read a newer file.

## Applying the theme

- `DashboardShell` reads `workspaceTheme(activeWorkspace(document))` and sets `data-theme={theme}` on the `.shell` element.
- CSS variables for each theme override the base `:root` tokens under `.shell[data-theme="..."]`.
- Dark variants live inside `@media (prefers-color-scheme: dark)` and target the same selectors.
- The `default` theme does not duplicate the current palette. It uses the existing `:root` tokens.
- Add `background-color: var(--bg)` and `color: var(--text)` to `.shell` so the themed background covers the workspace area behind panels.
- Dialogs render inside `.shell`, so they inherit the active theme without extra work.
- Switching workspaces changes `data-theme` immediately. Changing the Theme select changes it immediately and saves through the existing autosave debounce.

## Theme tokens and looks

Every theme sets the existing variables: `--bg`, `--surface`, `--surface-alt`, `--border`, `--text`, `--muted`, `--accent`, `--accent-text`, `--danger`, `--danger-bg`, `--flash-bg`, `--flash-ring`, `--shadow`, and `--radius`. Themes also set `--font-body`, `--font-heading`, and `--button-radius`.

### Default

Keep the current light and dark palettes, Inter font stack, 8px radius, and existing shadows.

- Light: `--bg #f2f4f7`, `--surface #ffffff`, `--surface-alt #eef1f5`, `--border #d6dbe3`, `--text #1c2128`, `--muted #5b6472`, `--accent #2f6fed`, `--accent-text #ffffff`, `--danger #b42318`, `--danger-bg #fde8e6`, `--flash-bg #ffe58a`, `--flash-ring #f5b800`, `--shadow 0 1px 2px rgba(16, 24, 40, 0.08)`.
- Dark: `--bg #14171c`, `--surface #1d2128`, `--surface-alt #252a33`, `--border #323842`, `--text #e8ebf0`, `--muted #9aa3b2`, `--accent #5b8cff`, `--accent-text #0f1218`, `--danger #ff8a80`, `--danger-bg #43201f`, `--flash-bg #5a4a12`, `--flash-ring #f5b800`, `--shadow 0 1px 2px rgba(0, 0, 0, 0.4)`.
- Fonts: body and heading use `Inter, Avenir, Helvetica, Arial, sans-serif`. `--button-radius` equals `--radius`.

### Fantasy

Parchment surfaces, wax-seal red accent, serif type, and double panel borders.

- Light: `--bg #f3e9d2`, `--surface #fff9ec`, `--surface-alt #eadbbd`, `--border #c9b48a`, `--text #2e2418`, `--muted #6f5b43`, `--accent #8b2f1f`, `--accent-text #fff8e8`, `--danger #a3261a`, `--danger-bg #f8ddd3`, `--flash-bg #f2df9d`, `--flash-ring #b8860b`, `--shadow 0 1px 2px rgba(80, 50, 20, 0.14)`, `--radius 6px`.
- Dark: `--bg #1c160f`, `--surface #2a2118`, `--surface-alt #352a1e`, `--border #5b4832`, `--text #f1e6cf`, `--muted #bcab8e`, `--accent #e08a5b`, `--accent-text #1a1208`, `--danger #ff8a70`, `--danger-bg #4a221a`, `--flash-bg #5a4512`, `--flash-ring #c9963a`, `--shadow 0 2px 8px rgba(0, 0, 0, 0.45)`, `--radius 6px`.
- Fonts: body and heading use `Georgia, "Palatino Linotype", "Book Antiqua", serif`.
- Detail: primary panels (`.zone--main`, `.zone--right`, `.timer-strip`, `.creature-drawer`) use a `3px double` border. Headings get slight letter spacing.

### Sci-fi

Deep space surfaces, cyan accent, monospace headings, sharp corners, and a subtle glow.

- Light: `--bg #eaf1f6`, `--surface #ffffff`, `--surface-alt #e1ebf2`, `--border #a9c0d1`, `--text #0e1f2b`, `--muted #4f6b7e`, `--accent #007e9e`, `--accent-text #f5fdff`, `--danger #c92a42`, `--danger-bg #fde5e9`, `--flash-bg #b7f4ff`, `--flash-ring #00b7d4`, `--shadow 0 1px 2px rgba(0, 60, 80, 0.12)`, `--radius 2px`.
- Dark: `--bg #061017`, `--surface #0c1a24`, `--surface-alt #122736`, `--border #24485e`, `--text #d7f2ff`, `--muted #8bb4c8`, `--accent #34d5f2`, `--accent-text #04141c`, `--danger #ff6b81`, `--danger-bg #3a1520`, `--flash-bg #0f4a5e`, `--flash-ring #34d5f2`, `--shadow 0 0 14px rgba(52, 213, 242, 0.14)`, `--radius 2px`.
- Fonts: body uses `"Segoe UI", system-ui, sans-serif`; heading uses `ui-monospace, "Cascadia Code", Consolas, monospace`.
- Detail: section headings and sidebar headings are uppercase with wider letter spacing. Timer readouts and tracker values use the heading font. Dark mode panels get the cyan glow from `--shadow`.

### Modern

Graphite neutrals, burnt orange accent, crisp sans type, tight corners, and pill-shaped text buttons.

- Light: `--bg #f5f5f4`, `--surface #ffffff`, `--surface-alt #efeeec`, `--border #d6d3d0`, `--text #1b1b1a`, `--muted #66635f`, `--accent #c2410c`, `--accent-text #fff7f2`, `--danger #b42318`, `--danger-bg #fde8e6`, `--flash-bg #fde68a`, `--flash-ring #d97706`, `--shadow 0 1px 2px rgba(30, 25, 20, 0.08)`, `--radius 4px`.
- Dark: `--bg #141413`, `--surface #1d1d1b`, `--surface-alt #262523`, `--border #3a3835`, `--text #f0eee9`, `--muted #aaa59d`, `--accent #fb923c`, `--accent-text #1f1206`, `--danger #ff8a80`, `--danger-bg #43201f`, `--flash-bg #4b3b12`, `--flash-ring #f59e0b`, `--shadow 0 1px 3px rgba(0, 0, 0, 0.45)`, `--radius 4px`.
- Fonts: body and heading use `Inter, "Segoe UI", system-ui, sans-serif`.
- Detail: panel headings use the muted color, uppercase, and tighter size. `--button-radius` is `999px` for text buttons. Icon buttons, inputs, selects, and textareas keep `--radius`.

## Font token wiring

- Add `--font-body` and `--font-heading` to `:root`, both set to the current Inter stack. Add `--button-radius: var(--radius)`.
- `body` uses `font-family: var(--font-body)`.
- `h1`, `h2`, `h3`, `.sidebar__heading`, `.search-group__label`, `.timer-display`, and `.tracker-values` use `font-family: var(--font-heading)`.
- Text buttons use `var(--button-radius)`. `.icon-button` and the shared `input, textarea, select` rule keep `var(--radius)`. Form controls never become pill-shaped.

## Theme picker UI

Add a Theme control to the workspace block at the top of the sidebar, between the Workspace select and the workspace action buttons:

```text
+---------------------------+
| Workspace                 |
| [ Default            v ]  |
| Theme                     |
| [ Fantasy            v ]  |
| [New] [Save] [Rename] [X] |
+---------------------------+
```

- Use a visible `Theme` label associated with a native `<select>`.
- Options: `Default`, `Fantasy`, `Sci-fi`, `Modern`.
- Style the label like the existing sidebar heading. The select keeps the existing `.workspace-bar select` width and styling.
- The select shows the active workspace's resolved theme.
- Changing the select dispatches `SET_WORKSPACE_THEME` for the active workspace.
- Switching workspaces updates the select to the new workspace's theme. No extra dialog or confirmation is needed.

## Theme metadata module

Add `src/dashboard/themes.ts`:

- `THEME_OPTIONS`: ordered list of `{ id, label }` for Default, Fantasy, Sci-fi, and Modern.
- `DEFAULT_THEME = "default"`.
- `isWorkspaceTheme(value: unknown): value is WorkspaceTheme`.
- `workspaceTheme(workspace: Workspace): WorkspaceTheme` returns the workspace's theme when valid, otherwise `"default"`.

## Architecture and touchpoints

- `src/dashboard/types.ts`: add `WorkspaceTheme` and `Workspace.theme`.
- `src/dashboard/themes.ts`: theme options, type guard, and theme resolution.
- `src/dashboard/document.ts`: `createWorkspace` accepts optional `theme`.
- `src/dashboard/reducer.ts`: add `SET_WORKSPACE_THEME`; copy the active workspace theme in `SAVE_WORKSPACE_AS`.
- `src/dashboard/DashboardShell.tsx`: set `data-theme` on `.shell`.
- `src/dashboard/WorkspaceBar.tsx`: add the Theme label and select, wired to the active workspace.
- `src/App.css`: theme token blocks, font tokens, `.shell` background/color, fantasy/sci-fi/modern surface detail rules, and theme picker label style.
- `src-tauri/src/storage.rs`: `WorkspaceTheme` enum, optional `Workspace.theme`, migration default, and storage tests.
- `README.md`: document workspace themes.
- Focused tests in `src/dashboard/document.test.ts`, `src/dashboard/reducer.test.ts`, `src/dashboard/WorkspaceBar.test.tsx`, and `src/dashboard/DashboardShell.test.tsx`.

## Design calls

- Themes are per workspace, not app-wide.
- The initial set is Default, Fantasy, Sci-fi, and Modern.
- Light and dark variants follow the system color mode. There is no manual light/dark control.
- `theme` is an optional field in schema v2. Existing files load unchanged and default to `"default"`.
- **Save as…** copies the theme. **New blank** starts with Default.
- The theme is applied with `data-theme` on the shell element, not a global document class.
- System fonts only. No new dependency.
- Modern text buttons become pill-shaped; icon buttons stay square and form controls keep the base radius.

## What is left to the implementation plan

- Exact CSS selector groups for each theme's typography and surface details.
- Exact test cases and file additions for the UI, reducer, document, and Rust storage tests.
- README wording.
- Verification commands for frontend tests, build, and Rust tests.
