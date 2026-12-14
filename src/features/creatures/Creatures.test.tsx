import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  activeSession,
  createCreature,
  createEmptyDocument,
  createTracker,
} from "../../dashboard/document";
import type { AppDocument, Creature } from "../../dashboard/types";
import { renderWithDashboard } from "../../test/renderWithDashboard";
import { CreatureDrawer } from "./CreatureDrawer";
import { CreatureSidebarPanel } from "./CreatureSidebarPanel";

async function waitForLoad() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function documentWithCreatures(...creatures: Creature[]): AppDocument {
  const document = createEmptyDocument();
  document.library.creatures = creatures;
  return document;
}

function renderCreatures(document: AppDocument = createEmptyDocument()) {
  return renderWithDashboard(
    <>
      <CreatureSidebarPanel onClose={() => {}} />
      <CreatureDrawer />
    </>,
    document,
  );
}

function sampleGoblin(): Creature {
  return createCreature({
    id: "goblin-1",
    name: "Goblin",
    system: "Generic",
    tags: ["goblinoid"],
    maxHp: 9,
    fields: [
      { id: "field-1", label: "Armor", value: "15" },
      { id: "field-2", label: "Speed", value: "30 ft" },
    ],
    notes: "Sneaky",
  });
}

describe("Creatures", () => {
  it("creates a creature with ordered fields, parsed tags, max HP, and notes", async () => {
    const { readDocument } = renderCreatures();
    await waitForLoad();

    expect(screen.getByText(/no creatures/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "New creature" }));
    const scope = within(screen.getByRole("dialog", { name: "New creature" }));

    fireEvent.change(scope.getByLabelText("Creature name"), {
      target: { value: "  Goblin  " },
    });
    fireEvent.change(scope.getByLabelText("Game system"), {
      target: { value: "  Generic  " },
    });
    fireEvent.change(scope.getByLabelText("Creature tags, comma separated"), {
      target: { value: "  goblinoid , , forest ,  " },
    });
    fireEvent.change(scope.getByLabelText("Max HP"), { target: { value: "9" } });

    fireEvent.click(scope.getByRole("button", { name: "Add field" }));
    const labels = scope.getAllByLabelText("Field label");
    const values = scope.getAllByLabelText("Field value");
    expect(labels).toHaveLength(2);
    fireEvent.change(labels[0], { target: { value: "  Armor  " } });
    fireEvent.change(values[0], { target: { value: "  15  " } });
    fireEvent.change(labels[1], { target: { value: " Speed " } });
    fireEvent.change(values[1], { target: { value: " 30 ft " } });

    fireEvent.change(scope.getByLabelText("Notes"), {
      target: { value: "  Sneaky  " },
    });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const creatures = readDocument().library.creatures;
    expect(creatures).toHaveLength(1);
    expect(creatures[0]).toMatchObject({
      name: "Goblin",
      system: "Generic",
      tags: ["goblinoid", "forest"],
      maxHp: 9,
      notes: "Sneaky",
    });
    expect(
      creatures[0].fields.map((field) => ({
        label: field.label,
        value: field.value,
      })),
    ).toEqual([
      { label: "Armor", value: "15" },
      { label: "Speed", value: "30 ft" },
    ]);
    expect(screen.getByText("Goblin")).toBeInTheDocument();
  });

  it("validates name and max HP, ignores empty-label fields, and supports removing fields", async () => {
    const { readDocument } = renderCreatures();
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "New creature" }));
    const scope = within(screen.getByRole("dialog", { name: "New creature" }));
    const save = () => fireEvent.click(scope.getByRole("button", { name: "Save" }));

    save();
    expect(scope.getByRole("alert")).toHaveTextContent(/name/i);
    expect(readDocument().library.creatures).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Creature name"), {
      target: { value: "Valid" },
    });
    fireEvent.change(scope.getByLabelText("Max HP"), { target: { value: "-1" } });
    save();
    expect(scope.getByRole("alert")).toHaveTextContent(/max/i);
    expect(readDocument().library.creatures).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Max HP"), { target: { value: "many" } });
    save();
    expect(scope.getByRole("alert")).toHaveTextContent(/max/i);
    expect(readDocument().library.creatures).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Max HP"), { target: { value: "" } });
    fireEvent.change(scope.getByLabelText("Creature tags, comma separated"), {
      target: { value: " ,  " },
    });
    const values = scope.getAllByLabelText("Field value");
    fireEvent.change(values[0], { target: { value: "Ignored value" } });
    fireEvent.click(scope.getByRole("button", { name: "Add field" }));
    fireEvent.click(scope.getByRole("button", { name: "Add field" }));
    expect(scope.getAllByLabelText("Field label")).toHaveLength(3);
    const removeButtons = scope.getAllByRole("button", { name: "Remove field" });
    fireEvent.click(removeButtons[2]);
    expect(scope.getAllByLabelText("Field label")).toHaveLength(2);
    const remainingLabels = scope.getAllByLabelText("Field label");
    const remainingValues = scope.getAllByLabelText("Field value");
    fireEvent.change(remainingLabels[1], { target: { value: "  Armor  " } });
    fireEvent.change(remainingValues[1], { target: { value: " 15 " } });

    save();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const creatures = readDocument().library.creatures;
    expect(creatures).toHaveLength(1);
    expect(creatures[0].name).toBe("Valid");
    expect(creatures[0].tags).toEqual([]);
    expect(creatures[0].maxHp).toBeUndefined();
    expect(creatures[0].fields.map((field) => field.label)).toEqual(["Armor"]);
    expect(creatures[0].fields[0].value).toBe("15");
  });

  it("opens stat block tabs, switches tabs, and toggles the drawer panel", async () => {
    const goblin = sampleGoblin();
    const ogre = createCreature({ id: "ogre-1", name: "Ogre" });
    renderCreatures(documentWithCreatures(goblin, ogre));
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Open Goblin stat block" }));
    const drawer = screen.getByRole("region", { name: "Creature stat blocks" });
    const scope = within(drawer);
    expect(scope.getByRole("tab", { name: "Goblin" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(scope.getByRole("heading", { name: "Goblin" })).toBeInTheDocument();
    expect(scope.getByText("Generic")).toBeInTheDocument();
    expect(scope.getByText("goblinoid")).toBeInTheDocument();
    expect(scope.getByText("Max HP: 9")).toBeInTheDocument();
    expect(
      Array.from(drawer.querySelectorAll("dt")).map((node) => node.textContent),
    ).toEqual(["Armor", "Speed"]);
    expect(scope.getByText("15")).toBeInTheDocument();
    expect(scope.getByText("30 ft")).toBeInTheDocument();
    expect(scope.getByText("Sneaky")).toBeInTheDocument();
    expect(scope.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(scope.getByRole("button", { name: "Track HP" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open Ogre stat block" }));
    const goblinTab = scope.getByRole("tab", { name: "Goblin" });
    const ogreTab = scope.getByRole("tab", { name: "Ogre" });
    expect(goblinTab).toHaveAttribute("aria-selected", "false");
    expect(ogreTab).toHaveAttribute("aria-selected", "true");
    expect(scope.getByRole("heading", { name: "Ogre" })).toBeInTheDocument();

    fireEvent.click(goblinTab);
    expect(scope.getByRole("tab", { name: "Goblin" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(scope.getByRole("heading", { name: "Goblin" })).toBeInTheDocument();

    fireEvent.click(scope.getByRole("tab", { name: "Goblin" }));
    expect(scope.getByRole("tab", { name: "Goblin" })).toBeInTheDocument();
    expect(scope.getByRole("tab", { name: "Ogre" })).toBeInTheDocument();
    expect(scope.queryByRole("button", { name: "Track HP" })).not.toBeInTheDocument();

    fireEvent.click(scope.getByRole("tab", { name: "Goblin" }));
    expect(scope.getByRole("button", { name: "Track HP" })).toBeInTheDocument();
  });

  it("closes adjacent tabs and hides the drawer after the last tab closes", async () => {
    const goblin = sampleGoblin();
    const ogre = createCreature({ id: "ogre-1", name: "Ogre" });
    renderCreatures(documentWithCreatures(goblin, ogre));
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Open Goblin stat block" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Ogre stat block" }));
    const drawer = screen.getByRole("region", { name: "Creature stat blocks" });
    const scope = within(drawer);

    fireEvent.click(scope.getByRole("button", { name: "Close Ogre" }));
    expect(scope.queryByRole("tab", { name: "Ogre" })).not.toBeInTheDocument();
    expect(scope.getByRole("tab", { name: "Goblin" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(scope.getByRole("heading", { name: "Goblin" })).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Close Goblin" }));
    expect(
      screen.queryByRole("region", { name: "Creature stat blocks" }),
    ).not.toBeInTheDocument();
  });

  it("tracks HP without deduplication and uses zero when max HP is missing", async () => {
    const goblin = createCreature({ id: "goblin-1", name: "Goblin", maxHp: 9 });
    const ghost = createCreature({ id: "ghost-1", name: "Ghost" });
    const { readDocument } = renderCreatures(
      documentWithCreatures(goblin, ghost),
    );
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Open Goblin stat block" }));
    const drawer = screen.getByRole("region", { name: "Creature stat blocks" });
    const trackScope = within(drawer);
    fireEvent.click(trackScope.getByRole("button", { name: "Track HP" }));
    fireEvent.click(trackScope.getByRole("button", { name: "Track HP" }));

    let trackers = activeSession(readDocument()).trackers;
    expect(trackers).toHaveLength(2);
    expect(trackers[0].id).not.toBe(trackers[1].id);
    for (const tracker of trackers) {
      expect(tracker).toMatchObject({
        name: "Goblin",
        current: 9,
        max: 9,
        creatureId: "goblin-1",
      });
    }

    fireEvent.click(screen.getByRole("button", { name: "Open Ghost stat block" }));
    fireEvent.click(trackScope.getByRole("button", { name: "Track HP" }));
    trackers = activeSession(readDocument()).trackers;
    expect(trackers).toHaveLength(3);
    expect(trackers[2]).toMatchObject({
      name: "Ghost",
      current: 0,
      max: 0,
      creatureId: "ghost-1",
    });
  });

  it("confirms delete, removes the creature and tab, and unlinks trackers", async () => {
    const goblin = createCreature({ id: "goblin-1", name: "Goblin" });
    const document = createEmptyDocument();
    document.library.creatures = [goblin];
    activeSession(document).trackers = [
      createTracker({
        id: "tracker-1",
        name: "Goblin HP",
        current: 5,
        max: 9,
        creatureId: "goblin-1",
      }),
      createTracker({ id: "tracker-2", name: "Other HP", current: 3, max: 5 }),
    ];
    activeSession(document).openCreatureIds = ["goblin-1"];
    activeSession(document).activeCreatureTabId = "goblin-1";
    activeSession(document).statBlockDrawerExpanded = true;
    const { readDocument } = renderCreatures(document);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Delete Goblin" }));
    let dialog = screen.getByRole("dialog", { name: "Delete creature" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(readDocument().library.creatures).toHaveLength(1);
    expect(
      screen.getByRole("region", { name: "Creature stat blocks" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete Goblin" }));
    dialog = screen.getByRole("dialog", { name: "Delete creature" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const after = readDocument();
    expect(after.library.creatures).toHaveLength(0);
    expect(activeSession(after).openCreatureIds).toEqual([]);
    expect(activeSession(after).activeCreatureTabId).toBeNull();
    expect(activeSession(after).statBlockDrawerExpanded).toBe(false);
    expect(
      screen.queryByRole("region", { name: "Creature stat blocks" }),
    ).not.toBeInTheDocument();
    expect(activeSession(after).trackers).toHaveLength(2);
    expect(activeSession(after).trackers[0]).toMatchObject({
      id: "tracker-1",
      current: 5,
      max: 9,
    });
    expect(activeSession(after).trackers[0].creatureId).toBeUndefined();
    expect(activeSession(after).trackers[1]).toMatchObject({
      id: "tracker-2",
      current: 3,
      max: 5,
    });
    expect(activeSession(after).trackers[1].creatureId).toBeUndefined();
  });

  it("edits a creature from the stat block", async () => {
    const goblin = sampleGoblin();
    const { readDocument } = renderCreatures(
      documentWithCreatures(goblin),
    );
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Open Goblin stat block" }));
    const drawer = screen.getByRole("region", { name: "Creature stat blocks" });
    fireEvent.click(within(drawer).getByRole("button", { name: "Edit" }));

    const scope = within(screen.getByRole("dialog", { name: "Edit creature" }));
    expect(scope.getByLabelText("Creature name")).toHaveValue("Goblin");
    expect(scope.getByLabelText("Game system")).toHaveValue("Generic");
    expect(scope.getByLabelText("Creature tags, comma separated")).toHaveValue(
      "goblinoid",
    );
    expect(scope.getByLabelText("Max HP")).toHaveValue("9");
    expect(scope.getByLabelText("Notes")).toHaveValue("Sneaky");
    expect(scope.getAllByLabelText("Field label")).toHaveLength(2);

    fireEvent.change(scope.getByLabelText("Creature name"), {
      target: { value: "Hobgoblin" },
    });
    fireEvent.change(scope.getByLabelText("Max HP"), { target: { value: "12" } });
    fireEvent.change(scope.getAllByLabelText("Field value")[0], {
      target: { value: "17" },
    });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const creatures = readDocument().library.creatures;
    expect(creatures).toHaveLength(1);
    expect(creatures[0]).toMatchObject({
      id: "goblin-1",
      name: "Hobgoblin",
      maxHp: 12,
    });
    expect(creatures[0].fields[0]).toMatchObject({ label: "Armor", value: "17" });
    expect(within(drawer).getByRole("tab", { name: "Hobgoblin" })).toBeInTheDocument();
    expect(within(drawer).getByText("Max HP: 12")).toBeInTheDocument();
  });

  it("omits unresolved open creature ids and returns null when none resolve", async () => {
    const document = createEmptyDocument();
    activeSession(document).openCreatureIds = ["missing-1"];
    activeSession(document).activeCreatureTabId = "missing-1";
    activeSession(document).statBlockDrawerExpanded = true;
    renderWithDashboard(<CreatureDrawer />, document);
    await waitForLoad();
    expect(
      screen.queryByRole("region", { name: "Creature stat blocks" }),
    ).not.toBeInTheDocument();

    const goblin = sampleGoblin();
    const mixed = documentWithCreatures(goblin);
    activeSession(mixed).openCreatureIds = ["missing-1", "goblin-1"];
    activeSession(mixed).activeCreatureTabId = "goblin-1";
    activeSession(mixed).statBlockDrawerExpanded = true;
    renderWithDashboard(<CreatureDrawer />, mixed);
    await waitForLoad();
    const drawer = screen.getByRole("region", { name: "Creature stat blocks" });
    const scope = within(drawer);
    expect(scope.getAllByRole("tab")).toHaveLength(1);
    expect(scope.getByRole("tab", { name: "Goblin" })).toBeInTheDocument();
  });
});
