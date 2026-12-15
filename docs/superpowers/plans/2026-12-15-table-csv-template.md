# Random Table CSV Template Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the GM download a fillable random table CSV template from the Random tables panel.

**Architecture:** Keep the template filename, CSV header, and data URL helper in a small module under `src/features/tables/`. Render a download link with click feedback in the table sidebar actions. Reuse the shared link styling from the creature template.

**Tech Stack:** React 19, TypeScript, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-table-csv-template-design.md`

## Global Constraints

- Template is header-only with exactly `text,weight`.
- Suggested download filename is `My Table.csv`.
- Use a data URL from a TypeScript constant; add no dependency, public asset, or Tauri permission.
- Clicking the link must set status feedback and must not change the document.
- Do not add sample rows.

## Review Focus

- Header-only template imported before adding rows: `parseTableCsv` must keep the clear "no entries" error.
- Filled template row: it must import as `My Table` with text and weight preserved.
- Download filename contains a space: the link must download as `My Table.csv` and decode to the exact header.
- Clicking the link in the Tauri webview: the panel must show visible download-started feedback.

---

### Task 1: Template content and data URL helper

**Files:**
- Create: `src/features/tables/csvTemplate.ts`
- Test: `src/features/tables/csvTemplate.test.ts`

**Interfaces:**
- Produces: `TABLE_CSV_TEMPLATE_FILENAME = "My Table.csv"`
- Produces: `TABLE_CSV_TEMPLATE = "text,weight\n"`
- Produces: `tableCsvTemplateHref(): string`

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from "vitest";
import { parseTableCsv } from "./csvImport";
import {
  TABLE_CSV_TEMPLATE,
  TABLE_CSV_TEMPLATE_FILENAME,
  tableCsvTemplateHref,
} from "./csvTemplate";

describe("random table CSV template", () => {
  it("provides a header-only template with a table-ready filename", () => {
    expect(TABLE_CSV_TEMPLATE_FILENAME).toBe("My Table.csv");
    expect(TABLE_CSV_TEMPLATE).toBe("text,weight\n");
    const href = tableCsvTemplateHref();
    expect(href.startsWith("data:text/csv;charset=utf-8,")).toBe(true);
    expect(decodeURIComponent(href.slice(href.indexOf(",") + 1))).toBe(
      TABLE_CSV_TEMPLATE,
    );
  });

  it("imports a filled template row into the My Table table", () => {
    const filled = `${TABLE_CSV_TEMPLATE}Goblin,2\n`;
    const imported = parseTableCsv(
      TABLE_CSV_TEMPLATE_FILENAME,
      filled,
      () => "entry-1",
    );
    expect(imported).toEqual({
      name: "My Table",
      entries: [{ id: "entry-1", text: "Goblin", weight: 2 }],
    });
  });

  it("keeps the header-only template safe to import before filling rows", () => {
    expect(() =>
      parseTableCsv(TABLE_CSV_TEMPLATE_FILENAME, TABLE_CSV_TEMPLATE),
    ).toThrow(/no entries/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/features/tables/csvTemplate.test.ts`
Expected: FAIL because `./csvTemplate` does not exist.

- [ ] **Step 3: Implement the constants and helper**

```ts
export const TABLE_CSV_TEMPLATE_FILENAME = "My Table.csv";
export const TABLE_CSV_TEMPLATE = "text,weight\n";
export function tableCsvTemplateHref(): string {
  return `data:text/csv;charset=utf-8,${encodeURIComponent(TABLE_CSV_TEMPLATE)}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/features/tables/csvTemplate.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add src/features/tables/csvTemplate.ts src/features/tables/csvTemplate.test.ts; git commit -m "feat: add random table CSV template content" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`

---

### Task 2: Download link, feedback, docs, and verification

**Files:**
- Modify: `src/features/tables/TableSidebarPanel.tsx`
- Modify: `README.md`
- Test: `src/features/tables/Tables.test.tsx`

**Interfaces:**
- Consumes: `TABLE_CSV_TEMPLATE_FILENAME`, `tableCsvTemplateHref` from `./csvTemplate`.

- [ ] **Step 1: Write failing UI tests**

```ts
it("offers a downloadable random table CSV template", async () => {
  renderWithDashboard(
    <TableSidebarPanel onClose={() => {}} />,
    createEmptyDocument(),
  );
  await waitForLoad();

  const link = screen.getByRole("link", { name: "Download CSV template" });
  expect(link).toHaveAttribute("download", "My Table.csv");
  expect(link).toHaveAttribute(
    "title",
    "Rename the downloaded file to name the random table.",
  );
  const href = link.getAttribute("href") ?? "";
  expect(href.startsWith("data:text/csv;charset=utf-8,")).toBe(true);
  expect(decodeURIComponent(href.slice(href.indexOf(",") + 1))).toBe(
    "text,weight\n",
  );
});

it("shows feedback when the random table CSV template download starts", async () => {
  renderWithDashboard(
    <TableSidebarPanel onClose={() => {}} />,
    createEmptyDocument(),
  );
  await waitForLoad();

  const link = screen.getByRole("link", { name: "Download CSV template" });
  link.addEventListener("click", (event) => event.preventDefault(), {
    once: true,
  });
  fireEvent.click(link);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Template download started. Check your Downloads folder for My Table.csv.",
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/features/tables/Tables.test.tsx`
Expected: FAIL because there is no link named `Download CSV template`.

- [ ] **Step 3: Implement link, feedback, and README note**

In `TableSidebarPanel.tsx`, import:

```ts
import {
  TABLE_CSV_TEMPLATE_FILENAME,
  tableCsvTemplateHref,
} from "./csvTemplate";
```

Add after `CsvImportButton` inside `.sidebar-panel__actions`:

```tsx
<a
  href={tableCsvTemplateHref()}
  download={TABLE_CSV_TEMPLATE_FILENAME}
  title="Rename the downloaded file to name the random table."
  onClick={() =>
    setImportStatus(
      "Template download started. Check your Downloads folder for My Table.csv.",
    )
  }
>
  Download CSV template
</a>
```

In `README.md`, after the two table CSV examples and before the creature section, add: `Use **Download CSV template** in the Random tables panel to get a header-only template named \`My Table.csv\`. Rename the file to set the table name, then add one entry per row. The panel shows a confirmation when the download starts.`

- [ ] **Step 4: Run tests and build**

Run: `npm test -- src/features/tables/Tables.test.tsx src/features/tables/csvTemplate.test.ts`
Expected: PASS.

Run: `npm test`
Expected: all tests pass.

Run: `npm run build`
Expected: TypeScript and Vite build succeed.

- [ ] **Step 5: Commit**

Run: `git add src/features/tables/TableSidebarPanel.tsx src/features/tables/Tables.test.tsx README.md; git commit -m "feat: add downloadable random table CSV template" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"`
