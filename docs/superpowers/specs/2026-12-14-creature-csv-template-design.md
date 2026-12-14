# Creature CSV Template Design

Date: 2026-12-14
Status: Approved

## Intent and why

A GM needs a ready-made CSV file for collecting creature data outside the app. The template gives correct column names and a sensible library filename without requiring the GM to copy the README example.

## Approach

Render a download link in the Creature library panel whose `href` is a data URL generated from a TypeScript constant. The link uses `download="My Creatures.csv"`. This needs no new package, no Tauri permission, and no static public asset path assumptions. A public-file download would depend on WebView asset serving; a Tauri save dialog would add plugin and permission work for a tiny file.

## Behavior

- Add a `Download CSV template` link beside `New creature` and `Import CSV` in `CreatureSidebarPanel`.
- The template is header-only with columns `name,system,tags,maxHp,notes,AC,Speed`.
- The suggestion downloads as `My Creatures.csv`. Because the filename sets the creature library name, the user renames the file to name their library.
- Clicking the link sets the panel status message to confirm the download started and points to the Downloads folder. It does not change the document or clear import errors.
- The link title tells the user to rename the downloaded file to name the creature library.
- Style the link to match the panel buttons.

## Non-goals

- No template for random tables.
- No sample data rows, because they could be imported accidentally.
- No file-save dialog or Tauri filesystem/plugin changes.
- No inline template editor.

## Touchpoints

- `src/features/creatures/csvTemplate.ts`: template filename, CSV content, and data URL helper.
- `src/features/creatures/CreatureSidebarPanel.tsx`: download link in panel actions.
- `src/App.css`: link button styling.
- `src/features/creatures/Creatures.test.tsx`: link and content behavior tests.
- `README.md`: mention the template download and rename behavior.

## Tests

- Assert the template header matches the expected columns and filename is `My Creatures.csv`.
- Assert the data URL decodes to the CSV content.
- Assert a filled template row parses as a creature in the `My Creatures` library with `AC` and `Speed` as fields.
- Assert the Creature library panel shows the download link with the expected `download` name and decoded CSV header.
- Assert clicking the link shows status feedback that the download started in the Downloads folder.
