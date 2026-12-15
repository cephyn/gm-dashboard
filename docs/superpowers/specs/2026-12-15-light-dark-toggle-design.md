# Per-Workspace Light/Dark Pill Design

Date: 2026-12-15
Status: Approved

## Intent and why

The GM wants a visible sun/moon slider pill to switch a workspace between light and dark mode. Today the app has only the system light/dark setting through `prefers-color-scheme`. The RPG theme design listed "no manual light/dark switch" as a non-goal; this design replaces that non-goal.

The mode belongs to each workspace. One workspace can stay light and another can stay dark. A workspace with no saved choice follows the system setting until the GM clicks the pill.

## Goals

- Put a two-state sun/moon slider pill beside the Theme picker in `WorkspaceBar`.
- Store an optional `colorMode: "light" | "dark"` on each workspace.
- A workspace with no stored mode follows the live system setting.
- Clicking the pill sets the opposite mode for the active workspace and saves it through the existing autosave flow.
- Switching workspaces applies that workspace's mode and updates the pill state.
- Apply the mode with `data-color-mode` on the `.shell` element alongside `data-theme`.
- Keep every existing theme palette and genre detail. Light and dark token values do not change.
- Copy `colorMode` when the GM uses **Save as…**. **New blank** keeps no stored mode and follows the system.
- Make the pill an accessible switch with an accessible name, checked state, keyboard support, and focus ring.

## Non-goals

- No app-wide light/dark setting.
- No "System" option inside the pill and no UI to clear an explicit mode.
- No new themes, colors, fonts, or layout changes.
- No system/knowledge of time of day, Tauri theme APIs, or OS notifications.
- No keyboard shortcut for the pill.

## Anti-goals

- Do not break existing v2 files or make `colorMode` required.
- Do not reset a workspace's stored mode when the genre theme changes.
- Do not change panel sizes, fonts, or control layout when the mode changes. Light and dark use the same typography and geometry.
- Do not show the wrong mode on first render of a workspace that stores a mode. The effective mode is known during render from workspace data or the initial system check.
- Do not leave the pill out of sync with the shell when the system setting changes on a system-following workspace.
- Do not crash when `window.matchMedia` is missing, such as in jsdom or an older WebView. Use `"light"` as the fallback.

## Constraints

- Keep the existing Tauri v2, React 19, TypeScript, Vite, Vitest, and Rust stack.
- Keep `schemaVersion: 2`. `Workspace.colorMode` is optional.
- Rust uses `Option<WorkspaceColorMode>` with `#[serde(default, skip_serializing_if = "Option::is_none")]`. Enum values serialize as `"light"` and `"dark"`. Unknown values fail v2 validation like other invalid values.
- Use `Sun` and `Moon` from the existing `lucide-react` dependency. Mark both icons `aria-hidden="true"`.
- Apply the mode to `.shell` so the sidebar, panels, drawer, and dialogs all inherit it. Do not set a global document class.
- Set `color-scheme: light` or `color-scheme: dark` on the themed shell so native inputs, selects, and scrollbars match.
- Use the existing CSS variables. Keep system fonts and the existing light/dark palette values unchanged.
- System mode uses `window.matchMedia("(prefers-color-scheme: dark)")`. Listen for changes only while a workspace with no stored mode is active, or let the shared hook update all consumers.
- Windows is the primary development platform.

## Approaches considered

1. **`data-color-mode` on `.shell` with workspace data and a system-mode hook (chosen).** Each workspace may store `colorMode`. A shared hook reads the system mode and listens for changes. `DashboardShell` computes the effective mode and sets `data-color-mode` on `.shell`. CSS dark token blocks move from `@media (prefers-color-scheme: dark)` to `.shell[data-color-mode="dark"]` selectors. This keeps theming inside the shell, includes dialogs automatically, and is easy to assert in tests. The cost is rewriting the existing dark theme CSS blocks and adding a small `matchMedia` hook with a fallback.
2. **Set `data-color-mode` on `<html>` (rejected).** This gives simpler selectors and reaches the loading screen, but it reaches outside the shell, needs global cleanup between tests, and conflicts with the shell-scoped theme attribute pattern already used for genre themes.
3. **Use CSS `light-dark()` with `color-scheme` (rejected).** This reduces duplicate dark blocks, but it rewrites every token, relies on WebView support, and is harder to test in jsdom.

The implementation uses approach 1.

## Data model and persistence

```ts
export type ColorMode = "light" | "dark";

export type Workspace = {
  id: string;
  name: string;
  theme?: WorkspaceTheme;
  colorMode?: ColorMode;
  session: SessionState;
};
```

- `colorMode` is optional in stored data. A missing value, or an unknown value read by the UI, follows the system mode.
- `createWorkspace` accepts an optional `colorMode`. It writes the field only when a value is provided. The default workspace and **New blank** omit it, so they follow the system. **Save as…** passes the active workspace's `colorMode` into the copy.
- The new reducer action `SET_WORKSPACE_COLOR_MODE` has `{ id: string; mode: ColorMode }`. It updates only the workspace with that id. It returns the same state for an unknown workspace, an invalid mode, or when the workspace already stores that mode.
- Clicking the pill dispatches `SET_WORKSPACE_COLOR_MODE` with `mode` set to the opposite of the effective mode for the active workspace.
- Rust adds `WorkspaceColorMode` with values `light` and `dark` and `color_mode: Option<WorkspaceColorMode>` on `Workspace`. Existing v2 files load with `None`; v1 migration sets `None`; invalid values use the existing backup-and-error path. No schema version bump.

## Effective mode and system fallback

Add `src/dashboard/colorMode.ts`:

- `systemColorMode(): ColorMode` checks `window.matchMedia("(prefers-color-scheme: dark)")`. It returns `"dark"` when it matches and `"light"` otherwise. When `window` or `matchMedia` is unavailable, it returns `"light"`.
- `isColorMode(value: unknown): value is ColorMode` checks for `"light"` or `"dark"`.
- `workspaceColorMode(workspace: Workspace, systemMode: ColorMode): ColorMode` returns the stored mode when it is valid, otherwise `systemMode`.
- `useSystemColorMode(): ColorMode` starts from `systemColorMode()`. In an effect it subscribes to the media query `change` event when available and updates state when the system mode changes. It removes the listener on cleanup.
- Both `DashboardShell` and `WorkspaceBar` use `useSystemColorMode` and `workspaceColorMode` so the shell and pill always resolve the same mode. When a workspace stores a mode, system changes do not affect it.

## Applying the mode

- `DashboardShell` computes `const systemMode = useSystemColorMode();` and `const colorMode = workspaceColorMode(activeWorkspace(document), systemMode);`.
- Add `data-color-mode={colorMode}` to `.shell`.
- Keep the `.shell` rendering synchronous with that attribute. Do not apply it in an effect.
- Switching workspaces, changing the pill, or a system change while the workspace has no stored mode updates the attribute immediately on the next render.

### CSS restructuring

- Remove the `@media (prefers-color-scheme: dark)` blocks for `:root` and the shell theme blocks from `src/App.css`. Keep the `:root` light tokens as the base for the app loading screen and body.
- Add default dark tokens under `.shell[data-color-mode="dark"]` using the current `:root` dark values.
- Add `.shell[data-color-mode="light"] { color-scheme: light; }` and `.shell[data-color-mode="dark"] { color-scheme: dark; }`.
- Keep the existing light theme token blocks (`.shell[data-theme="fantasy"]`, `.shell[data-theme="sci-fi"]`, `.shell[data-theme="modern"]`).
- Replace each dark theme block with a combined selector:
  - `.shell[data-theme="fantasy"][data-color-mode="dark"]`
  - `.shell[data-theme="sci-fi"][data-color-mode="dark"]`
  - `.shell[data-theme="modern"][data-color-mode="dark"]`
- Order the CSS so `.shell[data-color-mode="dark"]` comes before the light theme blocks, and the combined dark theme blocks come after the light theme blocks. This keeps theme light tokens from leaking into dark mode and gives the combined dark selector the final override.
- Do not change any token value, font stack, radius, shadow, or surface detail rule.
- Existing genre surface-detail rules that use `.shell[data-theme="..."]` stay unchanged.

## Pill UI

Place the pill beside the Theme select in the workspace block:

```text
Theme
[ Fantasy        v ]  [ ☀  ●   ☾ ]
```

- Use a native `<button type="button">` with `role="switch"`, `aria-checked={colorMode === "dark"}`, and `aria-label="Dark mode"`.
- Set `title` to `"Switch to light mode"` when the effective mode is dark and `"Switch to dark mode"` when it is light.
- Render `Sun` on the left and `Moon` on the right, both 14px and `aria-hidden="true"`. Render a circular thumb span between them.
- The thumb sits on the left in light mode and slides to the right in dark mode with a short transform transition. Respect `prefers-reduced-motion` by disabling the transition.
- Style the pill with existing variables: border `var(--border)`, background `var(--surface-alt)`, thumb `var(--accent)`, and muted icon color. Use the same height as the Theme select and a full pill radius. It must match all four genre themes.
- Place the Theme label above a flex row containing the select (flexible width) and the pill (fixed width). Keep the workspace action buttons in their own row below.
- Use `type="button"` so the pill can never submit a neighboring form.
- Clicking or pressing Enter/Space toggles the active workspace's mode and saves through the existing debounce.

## Architecture and touchpoints

- `src/dashboard/types.ts`: add `ColorMode` and `Workspace.colorMode`.
- `src/dashboard/colorMode.ts`: `systemColorMode`, `isColorMode`, `workspaceColorMode`, and `useSystemColorMode`.
- `src/dashboard/document.ts`: `createWorkspace` accepts optional `colorMode`.
- `src/dashboard/reducer.ts`: add `SET_WORKSPACE_COLOR_MODE`; copy `colorMode` in `SAVE_WORKSPACE_AS`.
- `src/dashboard/DashboardShell.tsx`: read the system mode, compute the effective workspace mode, and set `data-color-mode` on `.shell`.
- `src/dashboard/WorkspaceBar.tsx`: add the Theme row with the select and the pill.
- `src/App.css`: convert dark media-query blocks to `data-color-mode` selectors and style the pill.
- `src-tauri/src/storage.rs`: `WorkspaceColorMode` enum, optional `Workspace.color_mode`, migration default, and storage tests.
- `README.md`: document the per-workspace light/dark pill.
- Focused tests in `colorMode.test.ts`, `document.test.ts`, `reducer.test.ts`, `WorkspaceBar.test.tsx`, `DashboardShell.test.tsx`, and Rust storage tests.

## Design calls

- Light/dark mode is per workspace, as chosen by the user.
- The pill is two-state. It has no System state and no reset-to-system control.
- A workspace with no stored `colorMode` follows the system setting live. Clicking the pill stores an explicit opposite mode.
- **Save as…** copies the mode. **New blank** and new documents start without one.
- The mode is applied with `data-color-mode` on `.shell`, not on the document.
- The shell gets an explicit `color-scheme` so native controls follow the workspace mode.
- Token values are unchanged. The CSS refactor only changes how dark blocks are selected.
- The pill is a native button with `role="switch"`.

## What is left to the implementation plan

- Exact pill markup, CSS class names, dimensions, transition duration, and reduced-motion rule.
- Exact test cases and file placement for the system-mode hook, UI, reducer, document, and Rust storage tests.
- README wording.
- Verification commands for frontend tests, build, Rust tests, and a browser check at a fixed viewport.
