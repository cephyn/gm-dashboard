# Random Table CSV Template Design

Date: 2026-12-15
Status: Approved

## Intent and why

The GM needs a ready-made CSV file for collecting random table entries outside the app. The template gives the correct `text` and `weight` columns and a sensible table filename.

## Approach

Render a download link in the Random tables panel whose `href` is a data URL generated from a TypeScript constant. The link uses `download="My Table.csv"`. This mirrors the creature template and needs no package, Tauri permission, or public asset path assumptions.

## Behavior

- Add a `Download CSV template` link beside `New table` and `Import CSV` in `TableSidebarPanel`.
- The template is header-only with columns `text,weight`.
- The suggested download filename is `My Table.csv`. The filename sets the random table name, so the user renames the file to name their table.
- Clicking the link sets the panel status to `Template download started. Check your Downloads folder for My Table.csv.`
- The link title tells the user to rename the downloaded file to name the random table.
- The shared `.sidebar-panel__actions a` styling from the creature template applies automatically.

## Non-goals

- No sample data rows, because they could be imported accidentally.
- No changes to the table editor or import parser.
- No file-save dialog or Tauri plugin changes.

## Touchpoints

- `src/features/tables/csvTemplate.ts`: template filename, CSV content, and data URL helper.
- `src/features/tables/TableSidebarPanel.tsx`: download link and status feedback.
- `src/features/tables/Tables.test.tsx`: content, import, link, and feedback tests.
- `README.md`: template download and rename behavior.

## Tests

- Assert the template header is `text,weight` and filename is `My Table.csv`.
- Assert the data URL decodes to the CSV content.
- Assert a filled template row imports as `My Table` with weight `2`.
- Assert the header-only template gives the existing no-entries error.
- Assert the panel link has the expected download name and decoded header.
- Assert clicking the link shows download-started feedback.
