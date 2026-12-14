# Creature CSV Template Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the GM download a fillable creature CSV template from the Creature library panel.

**Architecture:** Keep the template filename, CSV header, and data URL helper in a small module under `src/features/creatures/`. Render a download link in the creature sidebar actions using that helper. Style the link to match the panel buttons and document the behavior in the README.

**Tech Stack:** React 19, TypeScript, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-creature-csv-template-design.md`

## Global Constraints

- Template is header-only with columns `name,system,tags,maxHp,notes,AC,Speed`.
- Suggested download filename is `My Creatures.csv`.
- Use a data URL from a TypeScript constant; add no dependency, public asset, or Tauri permission.
- Clicking the link must not change app state, import errors, or import status.
- Do not add a table template or sample rows.

## Review Focus

- Header-only template imported before adding rows: `parseCreatureCsv` must still give the clear "no creatures" error instead of crashing.
- Filled template row with quoted tags and extra columns: it must import into the `My Creatures` library with `AC` and `Speed` as fields.
- Download filename contains a space: the link must download as `My Creatures.csv` and decode to the exact header.

---

### Task 1: Template content and data URL helper

**Files:**
- Create: `src/features/creatures/csvTemplate.ts`
- Test: `src/features/creatures/csvTemplate.test.ts`

**Interfaces:**
- Produces: `CREATURE_CSV_TEMPLATE_FILENAME = "My Creatures.csv"`
- Produces: `CREATURE_CSV_TEMPLATE = "name,system,tags,maxHp,notes,AC,Speed\n"`
- Produces: `creatureCsvTemplateHref(): string`

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from "vitest";
import { parseCreatureCsv } from "./csvImport";
import {
  CREATURE_CSV_TEMPLATE,
  CREATURE_CSV_TEMPLATE_FILENAME,
  creatureCsvTemplateHref,
} from "./csvTemplate";

describe("creature CSV template", () => {
  it("provides a header-only template with a library-ready filename", () => {
    expect(CREATURE_CSV_TEMPLATE_FILENAME).toBe("My Creatures.csv");
    expect(CREATURE_CSV_TEMPLATE).toBe(
      "name,system,tags,maxHp,notes,AC,Speed\n",
    );
    const href = creatureCsvTemplateHref();
    expect(href.startsWith("data:text/csv;charset=utf-8,")).toBe(true);
    expect(decodeURIComponent(href.slice(href.indexOf(",") + 1))).toBe(
      CREATURE_CSV_TEMPLATE,
    );
  });

  it("imports a filled template row into the My Creatures library", () => {
    const filled = `${CREATURE_CSV_TEMPLATE}Goblin,Generic,"goblinoid, forest",9,Sneaky,15,30 ft\n`;
    const imported = parseCreatureCsv(CREATURE_CSV_TEMPLATE_FILENAME, filled);
    expect(imported.library).toBe("My Creatures");
    expect(imported.creatures[0]).toMatchObject({
      name: "Goblin",
      library: "My Creatures",
      system: "Generic",
      tags: ["goblinoid", "forest"],
      maxHp: 9,
      notes: "Sneaky",
    });
    expect(
      imported.creatures[0].fields.map(({ label, value }) => ({ label, value })),
    ).toEqual([
      { label: "AC", value: "15" },
      { label: "Speed", value: "30 ft" },
    ]);
  });

  it("keeps the header-only template safe to import before filling rows", () => {
    expect(() =>
      parseCreatureCsv(CREATURE_CSV_TEMPLATE_FILENAME, CREATURE_CSV_TEMPLATE),
    ).toThrow(/no creatures/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/features/creatures/csvTemplate.test.ts`
Expected: FAIL because `./csvTemplate` does not exist.

- [ ] **Step 3: Implement the constants and helper**

```ts
export const CREATURE_CSV_TEMPLATE_FILENAME = "My Creatures.csv";
export const CREATURE_CSV_TEMPLATE =
  "name,system,tags,maxHp,notes,AC,Speed\n";
export function creatureCsvTemplateHref(): string {
  return `data:text/csv;charset=utf-8,${encodeURIComponent(CREATURE_CSV_TEMPLATE)}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/features/creatures/csvTemplate.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/features/creatures/csvTemplate.ts src/features/creatures/csvTemplate.test.ts; git commit -m "feat: add creature CSV template content" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`

---

### Task 2: Download link, styles, docs, and verification

**Files:**
- Modify: `src/features/creatures/CreatureSidebarPanel.tsx`
- Modify: `src/App.css`
- Modify: `README.md`
- Test: `src/features/creatures/Creatures.test.tsx`

**Interfaces:**
- Consumes: `CREATURE_CSV_TEMPLATE_FILENAME`, `creatureCsvTemplateHref` from `./csvTemplate`.

- [ ] **Step 1: Write failing UI test**

Add inside `describe("Creatures", ...)`:

```ts
it("offers a downloadable creature CSV template", async () => {
  renderCreatures();
  await waitForLoad();

  const link = screen.getByRole("link", { name: "Download CSV template" });
  expect(link).toHaveAttribute("download", "My Creatures.csv");
  expect(link).toHaveAttribute(
    "title",
    "Rename the downloaded file to name the creature library.",
  );
  const href = link.getAttribute("href") ?? "";
  expect(href.startsWith("data:text/csv;charset=utf-8,")).toBe(true);
  expect(decodeURIComponent(href.slice(href.indexOf(",") + 1))).toBe(
    "name,system,tags,maxHp,notes,AC,Speed\n",
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/features/creatures/Creatures.test.tsx`
Expected: FAIL because there is no link named `Download CSV template`.

- [ ] **Step 3: Implement link, styles, and README note**

In `CreatureSidebarPanel.tsx`, import:

```ts
import {
  CREATURE_CSV_TEMPLATE_FILENAME,
  creatureCsvTemplateHref,
} from "./csvTemplate";
```

Add after the `CsvImportButton` inside `.sidebar-panel__actions`:

```tsx
<a
  href={creatureCsvTemplateHref()}
  download={CREATURE_CSV_TEMPLATE_FILENAME}
  title="Rename the downloaded file to name the creature library."
>
  Download CSV template
</a>
```

In `App.css`, style `.sidebar-panel__actions a` to match the panel button padding, border, radius, surface background, inherited text color, and no underline; set the hover border to `var(--accent)`.

In `README.md`, after the creature CSV example, add: `Use **Download CSV template** in the Creature library panel to get a header-only template named \`My Creatures.csv\`. Rename the file to set the creature library name, then add one row per creature.`

- [ ] **Step 4: Run tests and build**

Run: `npm test -- src/features/creatures/Creatures.test.tsx src/features/creatures/csvTemplate.test.ts`
Expected: PASS.

Run: `npm test`
Expected: all tests pass.

Run: `npm run build`
Expected: TypeScript and Vite build succeed.

- [ ] **Step 5: Commit**

Run: `git add src/features/creatures/CreatureSidebarPanel.tsx src/App.css src/features/creatures/Creatures.test.tsx README.md; git commit -m "feat: add downloadable creature CSV template" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`
