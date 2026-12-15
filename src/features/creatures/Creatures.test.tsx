import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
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

function makeCsvFile(name: string, text: string): File {
  return new File([text], name, { type: "text/csv" });
}

function selectCsvFiles(input: HTMLElement, files: File[]): void {
  Object.defineProperty(input, "files", {
    value: files,
    configurable: true,
  });
  fireEvent.change(input);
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
    const closeTab = scope.getByRole("button", { name: "Close Goblin" });
    expect(closeTab).toHaveAttribute("title", "Close Goblin");
    expect(closeTab).toHaveTextContent("");
    expect(closeTab.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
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

  it("imports a creature CSV as a named library and groups its creatures", async () => {
    const { readDocument } = renderCreatures();
    await waitForLoad();

    const input = screen.getByLabelText("Import creatures CSV file");
    selectCsvFiles(input, [
      makeCsvFile(
        "Monsters.csv",
        "name,system,maxHp,AC\nGoblin,Generic,9,15",
      ),
    ]);

    await waitFor(() =>
      expect(readDocument().library.creatures).toHaveLength(1),
    );
    const [goblin] = readDocument().library.creatures;
    expect(goblin).toMatchObject({
      name: "Goblin",
      library: "Monsters",
      system: "Generic",
      maxHp: 9,
    });
    expect(goblin.fields).toMatchObject([{ label: "AC", value: "15" }]);
    expect(screen.getByRole("status")).toHaveTextContent("Imported 1 CSV file.");
    const group = screen.getByRole("region", {
      name: "Monsters creatures",
    });
    expect(within(group).getByText("Monsters (1)")).toBeInTheDocument();
    expect(within(group).getByText("Goblin")).toBeInTheDocument();
  });

  it("groups libraries in first-appearance order and puts unassigned creatures last", async () => {
    const document = documentWithCreatures(
      createCreature({ id: "g1", name: "Goblin", library: "Monsters" }),
      createCreature({ id: "v1", name: "Villager" }),
      createCreature({ id: "w1", name: "Wolf", library: "Beasts" }),
      createCreature({ id: "o1", name: "Ogre", library: "Monsters" }),
    );
    renderCreatures(document);
    await waitForLoad();

    const headings = screen
      .getAllByRole("heading", { level: 4 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(["Monsters (2)", "Beasts (1)", "No library (1)"]);
    expect(
      within(
        screen.getByRole("region", { name: "Monsters creatures" }),
      ).getByText("Ogre"),
    ).toBeInTheDocument();
  });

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

  it("keeps the flat creature list when no creature has a library", async () => {
    renderCreatures(
      documentWithCreatures(createCreature({ id: "c1", name: "Goblin" })),
    );
    await waitForLoad();

    expect(screen.getByText("Goblin")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 4 })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^(Expand|Collapse) / }),
    ).not.toBeInTheDocument();
  });

  it("saves and clears an optional creature library with existing suggestions", async () => {
    const initial = documentWithCreatures(
      createCreature({ id: "g1", name: "Goblin", library: "Monsters" }),
    );
    const { readDocument } = renderCreatures(initial);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "New creature" }));
    let dialog = screen.getByRole("dialog", { name: "New creature" });
    let scope = within(dialog);
    const libraryInput = scope.getByLabelText("Creature library");
    const list = window.document.getElementById(
      libraryInput.getAttribute("list") ?? "",
    );
    expect(list?.querySelector('option[value="Monsters"]')).not.toBeNull();

    fireEvent.change(scope.getByLabelText("Creature name"), {
      target: { value: "Kobold" },
    });
    fireEvent.change(libraryInput, { target: { value: "  Monsters  " } });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    let kobold = readDocument().library.creatures.find(
      (creature) => creature.name === "Kobold",
    );
    expect(kobold?.library).toBe("Monsters");

    fireEvent.click(screen.getByRole("button", { name: "Edit Kobold" }));
    dialog = screen.getByRole("dialog", { name: "Edit creature" });
    scope = within(dialog);
    expect(scope.getByLabelText("Creature library")).toHaveValue("Monsters");
    fireEvent.change(scope.getByLabelText("Creature library"), {
      target: { value: "  " },
    });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));

    kobold = readDocument().library.creatures.find(
      (creature) => creature.name === "Kobold",
    );
    expect(kobold?.library).toBeUndefined();
  });

  it("shows the library in the creature stat block", async () => {
    renderCreatures(
      documentWithCreatures(
        createCreature({ id: "g1", name: "Goblin", library: "Monsters" }),
      ),
    );
    await waitForLoad();

    fireEvent.click(
      screen.getByRole("button", { name: "Open Goblin stat block" }),
    );
    const drawer = screen.getByRole("region", { name: "Creature stat blocks" });
    expect(
      within(drawer).getByText("Library: Monsters"),
    ).toBeInTheDocument();
  });

  it("asks before appending or replacing a creature library", async () => {
    const initial = documentWithCreatures(
      createCreature({ id: "g1", name: "Goblin", library: "Monsters" }),
      createCreature({ id: "w1", name: "Wolf", library: "Monsters" }),
      createCreature({ id: "b1", name: "Boar", library: "Beasts" }),
    );
    const { readDocument } = renderCreatures(initial);
    await waitForLoad();
    const input = screen.getByLabelText("Import creatures CSV file");

    selectCsvFiles(input, [
      makeCsvFile("monsters.csv", "name,system\nKobold,Generic"),
    ]);
    let dialog = await screen.findByRole("dialog", {
      name: "Name already exists",
    });
    expect(within(dialog).getByLabelText("monsters action")).toHaveValue(
      "replace",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(readDocument().library.creatures).toHaveLength(3);

    selectCsvFiles(input, [
      makeCsvFile("monsters.csv", "name,system\nKobold,Generic"),
    ]);
    dialog = await screen.findByRole("dialog", { name: "Name already exists" });
    fireEvent.change(within(dialog).getByLabelText("monsters action"), {
      target: { value: "append" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Import" }));

    let creatures = readDocument().library.creatures;
    expect(creatures.map((creature) => creature.name)).toEqual([
      "Goblin",
      "Wolf",
      "Boar",
      "Kobold",
    ]);
    expect(creatures[3].library).toBe("Monsters");
    expect(screen.getByRole("status")).toHaveTextContent("Imported 1 CSV file.");

    selectCsvFiles(input, [
      makeCsvFile("MONSTERS.csv", "name,system\nKobold,Generic"),
    ]);
    dialog = await screen.findByRole("dialog", { name: "Name already exists" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Import" }));

    creatures = readDocument().library.creatures;
    expect(creatures.map((creature) => creature.name)).toEqual([
      "Boar",
      "Kobold",
    ]);
    expect(creatures[1].library).toBe("Monsters");
  });

  it("shows creature CSV errors and blocks the whole selection", async () => {
    const initial = documentWithCreatures(
      createCreature({ id: "g1", name: "Goblin", library: "Monsters" }),
    );
    const { readDocument } = renderCreatures(initial);
    await waitForLoad();
    const input = screen.getByLabelText("Import creatures CSV file");

    selectCsvFiles(input, [
      makeCsvFile("Good.csv", "name\nKobold"),
      makeCsvFile("Bad.csv", "title,system\nKobold,Generic"),
    ]);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Bad\.csv/i);
    expect(alert).toHaveTextContent(/name column/i);
    expect(readDocument().library.creatures).toHaveLength(1);

    selectCsvFiles(input, [
      makeCsvFile("Monsters.csv", "name\nKobold"),
      makeCsvFile("monsters.csv", "name\nOrc"),
    ]);
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Multiple files use the creature library "Monsters"/i,
      ),
    );
    expect(readDocument().library.creatures).toHaveLength(1);
  });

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

  it("shows feedback when the creature CSV template download starts", async () => {
    renderCreatures();
    await waitForLoad();

    const link = screen.getByRole("link", { name: "Download CSV template" });
    link.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    });
    fireEvent.click(link);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Template download started. Check your Downloads folder for My Creatures.csv.",
    );
  });
});
