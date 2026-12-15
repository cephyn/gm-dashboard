# Creature Library Collapse Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add expand/collapse toggles to each creature library group in the creature sidebar panel.

**Architecture:** Add component-local collapsed state keyed by library label. Each grouped library gets a shared `IconButton` with `ChevronDown` or `ChevronRight`, `aria-expanded`, and `aria-controls`. The existing creature list stays in the DOM with the `hidden` attribute when collapsed. The flat ungrouped list is unchanged.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, React Testing Library, `lucide-react`.

**Spec:** `docs/superpowers/specs/2026-12-15-creature-library-collapse-design.md`

## Global Constraints

- Groups start expanded. Collapsed state resets when the panel unmounts.
- Use the shared `IconButton` pattern: accessible name, tooltip, 16px hidden icon, and compact hit target.
- Keep `No library` collapsible and leave the flat ungrouped list unchanged.
- Preserve grouping order, creature actions, import behavior, and search behavior.
- The worktree already has unrelated uncommitted changes, including previous icon-button work. Do not create git commits.

## Review Focus

- The toggle button exposes `aria-expanded` and `aria-controls` and switches between `Collapse <library>` and `Expand <library>`. The feature test pins both labels, `aria-expanded`, and the controlled list id.
- Collapsing one group hides only that group's list while other groups remain visible. The feature test checks two groups and `No library`.
- The list stays in the DOM when collapsed, so `aria-controls` stays valid. CSS must override the existing flex display for hidden lists.
- The flat creature list has no group toggle. The existing flat-list test pins that behavior.
- Group headings keep their exact `Library (count)` text so existing grouping tests continue to pass.

---

### Task 1: Add creature library group toggles

**Files:**
- Modify: `src/features/creatures/CreatureSidebarPanel.tsx`
- Modify: `src/App.css`
- Test: `src/features/creatures/Creatures.test.tsx`

**Interfaces:**
- Consumes: `IconButton` with `{ label, icon, onClick, "aria-expanded"?, "aria-controls"? }` from `src/components/IconButton.tsx`.
- Adds component-local state `collapsedGroups: Set<string>` and `toggleGroup(label: string): void`.
- Adds optional options to `renderCreatureItems(items: Creature[], options?: { id?: string; hidden?: boolean })`.

- [x] **Step 1: Write the failing tests**

Add this test to `src/features/creatures/Creatures.test.tsx` inside `describe("Creatures", ...)`:

```tsx
  it("expands and collapses creature library groups independently", async () => {
    const document = documentWithCreatures(
      createCreature({ id: "g1", name: "Goblin", library: "Monsters" }),
      createCreature({ id: "o1", name: "Ogre", library: "Monsters" }),
      createCreature({ id: "w1", name: "Wolf", library: "Beasts" }),
      createCreature({ id: "v1", name: "Villager" }),
    );
    renderCreatures(document);
    await waitForLoad();

    const monsters = screen.getByRole("region", { name: "Monsters creatures" });
    const beasts = screen.getByRole("region", { name: "Beasts creatures" });
    const noLibrary = screen.getByRole("region", {
      name: "No library creatures",
    });

    const collapse = within(monsters).getByRole("button", {
      name: "Collapse Monsters",
    });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    expect(collapse).toHaveAttribute("title", "Collapse Monsters");
    const listId = collapse.getAttribute("aria-controls");
    expect(listId).not.toBeNull();
    expect(window.document.getElementById(listId ?? "")).toContainElement(
      within(monsters).getByText("Goblin"),
    );
    expect(within(monsters).getByRole("list")).toBeInTheDocument();

    fireEvent.click(collapse);

    const expand = within(monsters).getByRole("button", {
      name: "Expand Monsters",
    });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(expand).toHaveAttribute("title", "Expand Monsters");
    expect(expand.getAttribute("aria-controls")).toBe(listId);
    expect(within(monsters).getByText("Monsters (2)")).toBeInTheDocument();
    expect(within(monsters).queryByRole("list")).not.toBeInTheDocument();
    expect(
      within(monsters).queryByRole("button", { name: "Edit Goblin" }),
    ).not.toBeInTheDocument();
    expect(
      within(beasts).getByRole("button", { name: "Collapse Beasts" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(within(beasts).getByText("Wolf")).toBeInTheDocument();
    expect(
      within(noLibrary).getByRole("button", { name: "Collapse No library" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(within(noLibrary).getByText("Villager")).toBeInTheDocument();

    fireEvent.click(expand);
    expect(
      within(monsters).getByRole("button", { name: "Collapse Monsters" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(within(monsters).getByRole("list")).toBeInTheDocument();
    expect(within(monsters).getByText("Goblin")).toBeInTheDocument();
  });
```

In the existing `"keeps the flat creature list when no creature has a library"` test, add:

```tsx
    expect(
      screen.queryByRole("button", { name: /^(Expand|Collapse) / }),
    ).not.toBeInTheDocument();
```

- [x] **Step 2: Run the test and confirm failure**

Run:
```powershell
npm test -- src/features/creatures/Creatures.test.tsx
```
Expected: FAIL because the group toggle buttons do not exist.

- [x] **Step 3: Implement the group toggles**

In `src/features/creatures/CreatureSidebarPanel.tsx`:

- Update the React import to include `useId`.
- Update the Lucide import to include `ChevronDown, ChevronRight`.
- Add component state:

```tsx
  const groupIdPrefix = useId();
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    () => new Set(),
  );

  const toggleGroup = (label: string) => {
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(label)) {
        next.delete(label);
      } else {
        next.add(label);
      }
      return next;
    });
  };
```

- Change `renderCreatureItems` to accept optional list options and render:

```tsx
  const renderCreatureItems = (
    items: Creature[],
    options?: { id?: string; hidden?: boolean },
  ) => (
    <ul
      id={options?.id}
      hidden={options?.hidden}
      className="creature-list"
    >
```

- Replace the grouped map body with:

```tsx
          {groups.map((group, index) => {
            const isExpanded = !collapsedGroups.has(group.label);
            const listId = `${groupIdPrefix}-group-${index}`;
            return (
              <section
                key={group.label}
                className="creature-group"
                aria-label={`${group.label} creatures`}
              >
                <header className="creature-group__header">
                  <IconButton
                    label={
                      isExpanded
                        ? `Collapse ${group.label}`
                        : `Expand ${group.label}`
                    }
                    icon={isExpanded ? ChevronDown : ChevronRight}
                    aria-expanded={isExpanded}
                    aria-controls={listId}
                    onClick={() => toggleGroup(group.label)}
                  />
                  <h4 className="creature-group__heading">
                    {`${group.label} (${group.creatures.length})`}
                  </h4>
                </header>
                {renderCreatureItems(group.creatures, {
                  id: listId,
                  hidden: !isExpanded,
                })}
              </section>
            );
          })}
```

In `src/App.css`:

- Add after the `.creature-group__heading` rule:

```css
.creature-group__header {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}
```

- Add after the `.table-list, .creature-list` rule:

```css
.creature-list[hidden] {
  display: none;
}
```

- [x] **Step 4: Run the tests and confirm pass**

Run:
```powershell
npm test -- src/features/creatures/Creatures.test.tsx
```
Expected: PASS.

- [x] **Step 5: Run full verification**

Run:
```powershell
npm test
npm run build
```
Expected: all 19 test files pass and the production build exits 0.
