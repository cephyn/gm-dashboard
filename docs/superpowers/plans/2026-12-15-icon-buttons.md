# Icon Buttons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Replace common text-button labels with standard, accessible Lucide icons to reduce visual noise on the live play screen.

**Architecture:** Add one shared `IconButton` component. Every icon-only button gets a compact square style, a 16px `aria-hidden` icon, an `aria-label`, and a matching `title` tooltip. Feature components replace repeated action labels with icons while preserving existing action behavior and accessible names. Dialog confirmations, form submit buttons, feature navigation, and timer `-1m`/`+1m` controls keep text.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, React Testing Library, `lucide-react`.

**Spec:** `docs/superpowers/specs/2026-12-15-icon-buttons-design.md`

## Global Constraints

- Preserve existing action behavior, disabled states, and dispatch logic. Do not change data models, forms, validation, import parsing, or persistence.
- Keep text on feature navigation buttons, search results, dialog confirmation buttons, sidebar form submit buttons, and timer `-1m`/`+1m` buttons.
- Keep existing accessible names where they are already clear. Each icon-only button needs a non-empty `aria-label` and matching `title`.
- Mark icons `aria-hidden="true"`.
- Use `X` for closing or dismissing panels, dialogs, tabs, and active table tiles. Use `Trash2` for deleting library data or removing cards, timers, entries, and fields.
- The worktree already has unrelated uncommitted changes in `src/dashboard/reducer.ts`, `src/dashboard/reducer.test.ts`, `src/dashboard/timerMath.ts`, `src/dashboard/timerMath.test.ts`, `src/features/timers/TimerStrip.tsx`, and `src/features/timers/Timers.test.tsx`. Preserve them, and do not include them in a commit. Skip git commit steps for this plan.
- Windows workspace: use `C:\AppDev\gm-dashboard` as the working directory.

## Review Focus

- Icon-only buttons must expose an accessible name and tooltip to keyboard and screen-reader users. `IconButton.test.tsx` pins both attributes.
- Dynamic toggle actions must switch both icon and label: `Start`/`Pause` and `Mute`/`Unmute`. `Timers.test.tsx` pins both states.
- CSV import and template download must stay identifiable as icon-only controls. `CsvImportButton.test.tsx`, `Tables.test.tsx`, and `Creatures.test.tsx` pin the accessible names and download title.
- Close versus delete must stay distinct: `X` dismisses views, `Trash2` removes stored data. Existing feature tests pin the destructive confirm dialogs.
- Text-preserved actions must not become ambiguous. Existing tests pin `Save`, `Cancel`, `Delete`, `Import`, `Add timer`, `Add tracker`, and `-1m`/`+1m`.

---

### Task 1: Add the IconButton foundation

**Files:**
- Modify: `package.json`, `package-lock.json` (via `npm install lucide-react`)
- Create: `src/components/IconButton.tsx`
- Create: `src/components/IconButton.test.tsx`
- Modify: `src/App.css`

**Interfaces:**
- Produces:
  ```ts
  import type { ButtonHTMLAttributes } from "react";
  import type { LucideIcon } from "lucide-react";

  export type IconButtonProps = Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    "aria-label" | "title" | "children"
  > & {
    label: string;
    icon: LucideIcon;
    tone?: "default" | "danger";
  };

  export function IconButton(props: IconButtonProps): JSX.Element;
  ```
- `IconButton` renders a native `<button>`. It defaults `type` to `"button"`, applies `className="icon-button"`, adds `icon-button--danger` when `tone === "danger"`, sets `aria-label={label}` and `title={label}`, and renders `<Icon size={16} strokeWidth={2} aria-hidden="true" />`.

- [x] **Step 1: Install `lucide-react`**

Run:
```powershell
npm install lucide-react
```
Expected: `package.json` lists `lucide-react` under `dependencies`, and `package-lock.json` updates.

- [x] **Step 2: Write the failing test**

Create `src/components/IconButton.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { Trash2 } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";

describe("IconButton", () => {
  it("renders an accessible icon-only button with a tooltip", () => {
    const onClick = vi.fn();
    render(<IconButton label="Delete Goblin" icon={Trash2} onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Delete Goblin" });

    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("title", "Delete Goblin");
    expect(button).toHaveTextContent("");
    expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("supports danger tone and disabled state", () => {
    const onClick = vi.fn();
    render(
      <IconButton
        label="Delete"
        icon={Trash2}
        tone="danger"
        disabled
        onClick={onClick}
      />,
    );
    const button = screen.getByRole("button", { name: "Delete" });

    expect(button).toBeDisabled();
    expect(button).toHaveClass("icon-button", "icon-button--danger");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("uses the explicit type when provided", () => {
    render(<IconButton label="Save" icon={Trash2} type="submit" />);
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute(
      "type",
      "submit",
    );
  });
});
```

- [x] **Step 3: Run the test and confirm failure**

Run:
```powershell
npm test -- src/components/IconButton.test.tsx
```
Expected: FAIL because `src/components/IconButton.tsx` does not exist.

- [x] **Step 4: Implement `IconButton` and styles**

Create `src/components/IconButton.tsx`:

```tsx
import type { ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";

export type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label" | "title" | "children"
> & {
  label: string;
  icon: LucideIcon;
  tone?: "default" | "danger";
};

export function IconButton({
  label,
  icon: Icon,
  tone = "default",
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  const classes = [
    "icon-button",
    tone === "danger" ? "icon-button--danger" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      {...props}
      type={type}
      className={classes}
      aria-label={label}
      title={label}
    >
      <Icon size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}
```

Add to `src/App.css` after the global `button` rules:

```css
.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.9rem;
  height: 1.9rem;
  padding: 0;
  flex: 0 0 auto;
  line-height: 0;
}

.icon-button svg {
  pointer-events: none;
}

.icon-button--danger:hover:not(:disabled) {
  border-color: var(--danger);
  color: var(--danger);
}

.sidebar-panel__actions a.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.9rem;
  height: 1.9rem;
  padding: 0;
}
```

- [x] **Step 5: Run the test and confirm pass**

Run:
```powershell
npm test -- src/components/IconButton.test.tsx
```
Expected: PASS for all three tests.

---

### Task 2: Convert shared components and workspace actions

**Files:**
- Modify: `src/components/Modal.tsx`
- Modify: `src/components/CsvImportButton.tsx`
- Modify: `src/dashboard/WorkspaceBar.tsx`
- Create: `src/components/CsvImportButton.test.tsx`
- Modify: `src/dashboard/WorkspaceBar.test.tsx`

**Interfaces:**
- Consumes: `IconButton` from Task 1 with `{ label, icon, tone?, type?, disabled?, onClick? }`.
- `Modal` close action: `label="Close dialog"`, `icon={X}`.
- `CsvImportButton` import action: `label={label}` (default `"Import CSV"`), `icon={Upload}`.
- `WorkspaceBar` actions:
  - `New blank` -> `FilePlus`
  - `Save as…` -> `Save`
  - `Rename` -> `Pencil`
  - `Delete` -> `Trash2`, `tone="danger"`

- [x] **Step 1: Write the failing tests**

Create `src/components/CsvImportButton.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CsvImportButton } from "./CsvImportButton";

describe("CsvImportButton", () => {
  it("renders the import action as an icon button with a tooltip", () => {
    render(
      <CsvImportButton
        inputLabel="Import tables CSV file"
        onFiles={vi.fn()}
      />,
    );

    const button = screen.getByRole("button", { name: "Import CSV" });
    expect(button).toHaveAttribute("title", "Import CSV");
    expect(button).toHaveTextContent("");
    expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByLabelText("Import tables CSV file")).toHaveAttribute(
      "type",
      "file",
    );
  });
});
```

Add this test to `src/dashboard/WorkspaceBar.test.tsx` inside `describe("WorkspaceBar", ...)`:

```tsx
  it("renders workspace actions as icon-only buttons with tooltips", async () => {
    renderWithDashboard(<WorkspaceBar />, createEmptyDocument());
    await waitForLoad();

    for (const name of ["New blank", "Save as…", "Rename", "Delete"]) {
      const button = screen.getByRole("button", { name });
      expect(button).toHaveAttribute("title", name);
      expect(button).toHaveTextContent("");
      expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
  });
```

- [x] **Step 2: Run the tests and confirm failure**

Run:
```powershell
npm test -- src/components/CsvImportButton.test.tsx src/dashboard/WorkspaceBar.test.tsx
```
Expected: FAIL because the buttons still render text labels and do not have the icon-button attributes.

- [x] **Step 3: Replace the implementations**

In `src/components/Modal.tsx`, import `X` from `lucide-react` and `IconButton` from `./IconButton`. Replace the header button with:

```tsx
<IconButton label="Close dialog" icon={X} onClick={onClose} />
```

In `src/components/CsvImportButton.tsx`, import `Upload` from `lucide-react` and `IconButton` from `./IconButton`. Replace the trigger button with:

```tsx
<IconButton
  label={label}
  icon={Upload}
  onClick={() => inputRef.current?.click()}
/>
```

In `src/dashboard/WorkspaceBar.tsx`, import `FilePlus, Pencil, Save, Trash2` from `lucide-react` and `IconButton` from `../components/IconButton`. Replace the four action buttons with:

```tsx
<IconButton
  label="New blank"
  icon={FilePlus}
  onClick={() =>
    dispatch({
      type: "CREATE_WORKSPACE",
      id: createId(),
      name: UNTITLED_WORKSPACE_NAME,
    })
  }
/>
<IconButton
  label="Save as…"
  icon={Save}
  onClick={() => openDialog("save")}
/>
<IconButton
  label="Rename"
  icon={Pencil}
  onClick={() => openDialog("rename")}
/>
<IconButton
  label="Delete"
  icon={Trash2}
  tone="danger"
  disabled={document.workspaces.length === 1}
  onClick={() => {
    const workspace = activeWorkspace(document);
    setDeleteTarget({ id: workspace.id, name: workspace.name });
  }}
/>
```

Keep the dialog `Cancel` and `Save`/`Rename` text buttons unchanged.

- [x] **Step 4: Run the tests and confirm pass**

Run:
```powershell
npm test -- src/components/CsvImportButton.test.tsx src/dashboard/WorkspaceBar.test.tsx
```
Expected: PASS.

---

### Task 3: Convert timer and health controls

**Files:**
- Modify: `src/features/timers/TimerStrip.tsx`
- Modify: `src/features/timers/TimerSidebarPanel.tsx`
- Modify: `src/features/health/HealthPanel.tsx`
- Modify: `src/features/health/HealthSidebarPanel.tsx`
- Modify: `src/features/health/TrackerCard.tsx`
- Modify: `src/features/timers/Timers.test.tsx`
- Modify: `src/features/health/Health.test.tsx`

**Interfaces:**
- Consumes: `IconButton` from Task 1.
- Timer actions:
  - Header add: `label="+ Timer"`, `icon={Plus}`
  - Running toggle: `label={isRunning ? "Pause" : "Start"}`, `icon={isRunning ? Pause : Play}`
  - Reset: `label="Reset"`, `icon={RotateCcw}`
  - Incremental adjust: `label="Decrease"`/`"Increase"`, `icon={Minus}`/`{Plus}`
  - Edit: `label="Edit"`, `icon={Pencil}`
  - Mute toggle: `label={timer.muted ? "Unmute" : "Mute"}`, `icon={timer.muted ? Volume2 : VolumeX}`
  - Remove: `label="Remove"`, `icon={Trash2}`, `tone="danger"`
  - Group adjust: `label="Decrease all"`/`"Increase all"`, `icon={ChevronsDown}`/`{ChevronsUp}`
  - Keep `-1m` and `+1m` as text buttons. Preserve the existing `now: Date.now()` and `canAdjust = timer.status !== "finished"` behavior.
- Sidebar close buttons: `label="Close panel"`, `icon={X}`.
- Health actions:
  - Header add: `label="+ Tracker"`, `icon={Plus}`
  - Damage: `label={`Damage ${tracker.name} by ${tracker.step}`}`, `icon={HeartMinus}`
  - Heal: `label={`Heal ${tracker.name} by ${tracker.step}`}`, `icon={HeartPlus}`
  - Reset: `label="Reset"`, `icon={RotateCcw}`
  - Edit: `label="Edit"`, `icon={Pencil}`
  - Remove: `label="Remove"`, `icon={Trash2}`, `tone="danger"`
  - Open stat block: `label="Open stat block"`, `icon={BookOpen}`

- [x] **Step 1: Write the failing tests**

Add this test to `src/features/timers/Timers.test.tsx` inside `describe("Timers", ...)`:

```tsx
  it("renders timer controls as icon-only buttons with tooltips", async () => {
    renderWithDashboard(
      <TimerStrip />,
      documentWithTimers(
        createTimer({ id: "timer-icon", name: "Round", durationMs: 60_000 }),
      ),
    );
    await waitForLoad();

    const scope = within(
      document.getElementById("item-timer-icon") as HTMLElement,
    );
    const start = scope.getByRole("button", { name: "Start" });
    expect(start).toHaveAttribute("title", "Start");
    expect(start).toHaveTextContent("");
    expect(start.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(scope.getByRole("button", { name: "Reset" })).toHaveAttribute(
      "title",
      "Reset",
    );
    expect(scope.getByRole("button", { name: "Edit" })).toHaveAttribute(
      "title",
      "Edit",
    );
  });
```

Add this test to `src/features/health/Health.test.tsx` inside `describe("Health trackers", ...)`:

```tsx
  it("renders tracker actions as icon-only buttons with tooltips", async () => {
    renderWithDashboard(
      <HealthPanel />,
      documentWithTrackers(
        createTracker({
          id: "icon-hero",
          name: "Hero",
          poolLabel: "HP",
          current: 10,
          max: 10,
          step: 3,
        }),
      ),
    );
    await waitForLoad();

    const scope = within(
      document.getElementById("item-icon-hero") as HTMLElement,
    );
    const damage = scope.getByRole("button", { name: "Damage Hero by 3" });
    expect(damage).toHaveAttribute("title", "Damage Hero by 3");
    expect(damage).toHaveTextContent("");
    expect(damage.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(scope.getByRole("button", { name: "Heal Hero by 3" })).toHaveAttribute(
      "title",
      "Heal Hero by 3",
    );
    expect(scope.getByRole("button", { name: "Edit" })).toHaveAttribute(
      "title",
      "Edit",
    );
  });
```

- [x] **Step 2: Run the tests and confirm failure**

Run:
```powershell
npm test -- src/features/timers/Timers.test.tsx src/features/health/Health.test.tsx
```
Expected: FAIL because the timer and tracker buttons still render text labels.

- [x] **Step 3: Replace the implementations**

In `src/features/timers/TimerStrip.tsx`, import the icons `ChevronsDown, ChevronsUp, Minus, Pause, Pencil, Play, Plus, RotateCcw, Trash2, Volume2, VolumeX` from `lucide-react` and `IconButton` from `../../components/IconButton`. Replace each listed button with `IconButton` using the exact labels and icons in the Interfaces block. Keep the `-1m`/`+1m` buttons unchanged.

In `src/features/timers/TimerSidebarPanel.tsx`, import `X` from `lucide-react` and `IconButton`. Replace the `Close panel` button with:

```tsx
<IconButton label="Close panel" icon={X} onClick={onClose} />
```

Keep the `Add timer` submit button unchanged.

In `src/features/health/HealthPanel.tsx`, import `Plus` from `lucide-react` and `IconButton`. Replace `+ Tracker` with:

```tsx
<IconButton label="+ Tracker" icon={Plus} onClick={() => setAdding(true)} />
```

In `src/features/health/HealthSidebarPanel.tsx`, import `X` from `lucide-react` and `IconButton`. Replace `Close panel` with:

```tsx
<IconButton label="Close panel" icon={X} onClick={onClose} />
```

Keep the `Add tracker` submit button unchanged.

In `src/features/health/TrackerCard.tsx`, import `BookOpen, HeartMinus, HeartPlus, Pencil, RotateCcw, Trash2` from `lucide-react` and `IconButton`. Replace the six action buttons using the exact labels and icons in the Interfaces block. Keep the `Current` label and input unchanged.

- [x] **Step 4: Run the tests and confirm pass**

Run:
```powershell
npm test -- src/features/timers/Timers.test.tsx src/features/health/Health.test.tsx
```
Expected: PASS.

---

### Task 4: Convert table and creature controls

**Files:**
- Modify: `src/features/tables/TableTiles.tsx`
- Modify: `src/features/tables/TableSidebarPanel.tsx`
- Modify: `src/features/tables/TableEditor.tsx`
- Modify: `src/features/creatures/CreatureSidebarPanel.tsx`
- Modify: `src/features/creatures/CreatureDrawer.tsx`
- Modify: `src/features/creatures/CreatureStatBlock.tsx`
- Modify: `src/features/creatures/CreatureEditor.tsx`
- Modify: `src/features/tables/Tables.test.tsx`
- Modify: `src/features/creatures/Creatures.test.tsx`

**Interfaces:**
- Consumes: `IconButton` from Task 1 and `CsvImportButton` from Task 2.
- Table tile actions:
  - Roll: `label={result !== undefined ? "Roll again" : "Roll"}`, `icon={Dices}`
  - Remove tile: `label={`Remove table ${table.name}`}`, `icon={X}`
- Table sidebar actions:
  - Close panel: `label="Close panel"`, `icon={X}`
  - New table: `label="New table"`, `icon={Plus}`
  - Download template link: `className="icon-button"`, `aria-label="Download CSV template"`, keep `title="Rename the downloaded file to name the random table."`, render `<Download size={16} strokeWidth={2} aria-hidden="true" />`
  - Active disabled marker: `label="Active"`, `icon={Check}`, `disabled`
  - Add to main panel: `label={`Add ${table.name} to main panel`}`, `icon={Plus}`
  - Edit: `label={`Edit ${table.name}`}`, `icon={Pencil}`
  - Delete: `label={`Delete ${table.name}`}`, `icon={Trash2}`, `tone="danger"`
- Table editor row actions: `Remove entry` -> `Trash2`, `Add entry` -> `Plus`. Keep `Save` as text.
- Creature sidebar actions:
  - Close panel -> `X`, New creature -> `Plus`
  - Download template link: `aria-label="Download CSV template"`, keep `title="Rename the downloaded file to name the creature library."`, `Download` icon
  - Open: `label={`Open ${creature.name} stat block`}`, `icon={BookOpen}`
  - Edit: `label={`Edit ${creature.name}`}`, `icon={Pencil}`
  - Delete: `label={`Delete ${creature.name}`}`, `icon={Trash2}`, `tone="danger"`
- Creature drawer tab close: `label={`Close ${creature.name}`}`, `icon={X}`.
- Creature stat block: `Edit` -> `Pencil`, `Track HP` -> `HeartPlus`.
- Creature editor row actions: `Remove field` -> `Trash2`, `Add field` -> `Plus`. Keep `Save` as text.

- [x] **Step 1: Write the failing tests**

In `src/features/tables/Tables.test.tsx`, add these assertions in the existing `"adds a table to the main panel, rolls weighted entries, and removes the tile"` test after `const tile = ...` and after the `Roll` button lookup:

```tsx
    const roll = within(tile).getByRole("button", { name: "Roll" });
    expect(roll).toHaveAttribute("title", "Roll");
    expect(roll).toHaveTextContent("");
    expect(roll.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
```

Use that `roll` variable in the existing `fireEvent.click(within(tile).getByRole("button", { name: "Roll" }))` call instead of looking it up twice.

In `src/features/creatures/Creatures.test.tsx`, add these assertions in the existing `"opens stat block tabs, switches tabs, and toggles the drawer panel"` test immediately after `const scope = within(drawer);`, which follows the `Open Goblin stat block` click:

```tsx
    const closeTab = scope.getByRole("button", { name: "Close Goblin" });
    expect(closeTab).toHaveAttribute("title", "Close Goblin");
    expect(closeTab).toHaveTextContent("");
    expect(closeTab.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
```

- [x] **Step 2: Run the tests and confirm failure**

Run:
```powershell
npm test -- src/features/tables/Tables.test.tsx src/features/creatures/Creatures.test.tsx
```
Expected: FAIL because the table and creature buttons still render text labels.

- [x] **Step 3: Replace the implementations**

In `src/features/tables/TableTiles.tsx`, import `Dices, X` from `lucide-react` and `IconButton`. Replace the roll and remove buttons with `IconButton` using the exact labels above.

In `src/features/tables/TableSidebarPanel.tsx`, import `Check, Download, Pencil, Plus, Trash2, X` from `lucide-react` and `IconButton`. Replace the sidebar buttons using the exact labels above. Replace the download anchor children with the `Download` icon and add `className="icon-button"` and `aria-label="Download CSV template"` while keeping its existing `title`, `href`, `download`, and `onClick` behavior.

In `src/features/tables/TableEditor.tsx`, import `Plus, Trash2` from `lucide-react` and `IconButton`. Replace `Remove entry` and `Add entry` with `IconButton` using the exact labels above. Keep the `Save` submit button unchanged.

In `src/features/creatures/CreatureSidebarPanel.tsx`, import `BookOpen, Download, Pencil, Plus, Trash2, X` from `lucide-react` and `IconButton`. Replace the sidebar buttons using the exact labels above. Replace the download anchor children with the `Download` icon and add `className="icon-button"` and `aria-label="Download CSV template"` while keeping its existing `title`, `href`, `download`, and `onClick` behavior.

In `src/features/creatures/CreatureDrawer.tsx`, import `X` from `lucide-react` and `IconButton`. Replace the close-tab button with:

```tsx
<IconButton
  label={`Close ${creature.name}`}
  icon={X}
  onClick={() =>
    dispatch({ type: "CLOSE_CREATURE_TAB", creatureId: creature.id })
  }
/>
```

Keep the tab button with the creature name unchanged.

In `src/features/creatures/CreatureStatBlock.tsx`, import `HeartPlus, Pencil` from `lucide-react` and `IconButton`. Replace `Edit` and `Track HP` with `IconButton` using the exact labels above.

In `src/features/creatures/CreatureEditor.tsx`, import `Plus, Trash2` from `lucide-react` and `IconButton`. Replace `Remove field` and `Add field` with `IconButton` using the exact labels above. Keep the `Save` submit button unchanged.

- [x] **Step 4: Run the tests and confirm pass**

Run:
```powershell
npm test -- src/features/tables/Tables.test.tsx src/features/creatures/Creatures.test.tsx
```
Expected: PASS. The template link tests still find the link by name `Download CSV template` and still see the rename title.

---

### Task 5: Run full verification

**Files:** None.

- [x] **Step 1: Run the full test suite**

Run:
```powershell
npm test
```
Expected: all test files pass, including the new `IconButton` and `CsvImportButton` tests.

- [x] **Step 2: Run the production build**

Run:
```powershell
npm run build
```
Expected: `tsc` and Vite finish with exit code 0.

- [x] **Step 3: Check the working tree**

Run:
```powershell
git status --short
```
Expected: only icon-button files, relevant test files, the design doc, the plan, and the pre-existing uncommitted changes appear. Do not commit.
