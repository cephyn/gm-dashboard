# Creature Library Collapse Design

Date: 2026-12-15
Status: Approved

## Intent and why

A creature library with many entries makes the creature sidebar panel long. The GM needs to hide one library while keeping the other library headings visible. The library groups already show a label and creature count.

## Approach

- Add one icon toggle button to each library group header, to the left of the group heading.
- Show `ChevronDown` when the group is expanded and `ChevronRight` when it is collapsed.
- Keep the shared `IconButton` so the control has the same compact hit target, tooltip, and accessible name style as other icon controls.
- Use these accessible names: `Collapse <library>` and `Expand <library>`. Set `aria-expanded` and point `aria-controls` at the creature list.
- Start every group expanded. This preserves current behavior and shows that a group can be collapsed.
- Store the collapsed state in component-local state. The state resets when the panel closes and reopens.
- Keep the group heading and creature count visible when collapsed. Hide the creature list with the `hidden` attribute and add a CSS rule so the existing flex styles do not override `hidden`.
- Apply the same toggle to the `No library` group. Leave the flat ungrouped list unchanged.
- Keep grouping order, creature actions, import behavior, and search behavior unchanged.

## Approaches considered

- **Header icon toggle (chosen).** It follows the existing icon-button pattern, keeps the heading text unchanged, and makes the control easy to find. The cost is that the heading row becomes slightly taller.
- **Whole heading as a text button (rejected).** This gives a larger click target, but it changes the heading from a label into a button and adds another text control to the panel.
- **Start collapsed (rejected for now).** This reduces initial height most, but it hides existing entries whenever the panel opens. Default expanded preserves current behavior.

## Non-goals

- No persistence of collapsed state across panel closes, workspace changes, or app restarts.
- No global collapse-all or expand-all control.
- No change to library grouping, creature order, import, search, or creature editor fields.

## Touchpoints

- `src/features/creatures/CreatureSidebarPanel.tsx`: group toggle state, toggle buttons, `aria-expanded`, `aria-controls`, and list `hidden` attribute.
- `src/App.css`: group header layout and `hidden` list rule.
- `src/features/creatures/Creatures.test.tsx`: toggle behavior, accessible names, state changes, and collapsed content checks.

## Tests

- A library group starts expanded with a `Collapse <library>` button and visible creature list.
- Clicking the toggle collapses that group, switches the button to `Expand <library>`, sets `aria-expanded` to `false`, and hides only that group's creature list.
- Clicking again expands the group and restores its creatures.
- Other library groups remain expanded.
- The flat creature list with no libraries keeps its current rendering and has no group toggle.
