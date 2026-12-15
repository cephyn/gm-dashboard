import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  activeSession,
  createCreature,
  createEmptyDocument,
  createTracker,
} from "../../dashboard/document";
import type { AppDocument, Creature, HealthTracker } from "../../dashboard/types";
import { renderWithDashboard } from "../../test/renderWithDashboard";
import { HealthPanel } from "./HealthPanel";
import { HealthSidebarPanel } from "./HealthSidebarPanel";

function documentWithTrackers(...trackers: HealthTracker[]): AppDocument {
  const document = createEmptyDocument();
  activeSession(document).trackers = trackers;
  return document;
}

function withCreatures(document: AppDocument, ...creatures: Creature[]): AppDocument {
  document.library.creatures = creatures;
  return document;
}

async function waitForLoad() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("Health trackers", () => {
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

  it("adds a tracker from the sidebar quick form with defaults and clears the form", async () => {
    const onClose = vi.fn();
    const { readDocument } = renderWithDashboard(
      <>
        <HealthSidebarPanel onClose={onClose} />
        <HealthPanel />
      </>,
      createEmptyDocument(),
    );
    await waitForLoad();

    expect(screen.getByText(/no health trackers/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Tracker name"), {
      target: { value: "Goblin" },
    });
    fireEvent.change(screen.getByLabelText("Max HP"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Add tracker" }));

    expect(activeSession(readDocument()).trackers).toHaveLength(1);
    expect(activeSession(readDocument()).trackers[0]).toMatchObject({
      name: "Goblin",
      poolLabel: "HP",
      current: 12,
      max: 12,
      step: 1,
      note: "",
    });
    expect(screen.getByText("Goblin")).toBeInTheDocument();
    expect(screen.getByText("12 / 12 HP")).toBeInTheDocument();
    expect(screen.getByLabelText("Tracker name")).toHaveValue("");
    expect(screen.getByLabelText("Max HP")).toHaveValue("");

    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("rejects an empty name, empty max, or negative max in the sidebar form", async () => {
    const { readDocument } = renderWithDashboard(
      <HealthSidebarPanel onClose={() => {}} />,
      createEmptyDocument(),
    );
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Add tracker" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/name/i);
    expect(activeSession(readDocument()).trackers).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("Tracker name"), { target: { value: "Bad" } });
    fireEvent.click(screen.getByRole("button", { name: "Add tracker" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(activeSession(readDocument()).trackers).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("Max HP"), { target: { value: "-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Add tracker" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/max/i);
    expect(activeSession(readDocument()).trackers).toHaveLength(0);
  });

  it("applies Damage and Heal by the tracker step, allows negatives, and resets to max", async () => {
    const tracker = createTracker({
      id: "hero-1",
      name: "Hero",
      poolLabel: "HP",
      current: 10,
      max: 10,
      step: 3,
    });
    const { readDocument } = renderWithDashboard(
      <HealthPanel />,
      documentWithTrackers(tracker),
    );
    await waitForLoad();

    const root = document.getElementById("item-hero-1");
    expect(root).not.toBeNull();
    const scope = within(root as HTMLElement);

    fireEvent.click(scope.getByRole("button", { name: "Damage Hero by 3" }));
    expect(activeSession(readDocument()).trackers[0].current).toBe(7);
    expect(scope.getByText("7 / 10 HP")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Heal Hero by 3" }));
    expect(activeSession(readDocument()).trackers[0].current).toBe(10);
    expect(scope.getByText("10 / 10 HP")).toBeInTheDocument();

    for (let i = 0; i < 4; i += 1) {
      fireEvent.click(scope.getByRole("button", { name: "Damage Hero by 3" }));
    }
    expect(activeSession(readDocument()).trackers[0].current).toBe(-2);
    expect(scope.getByText("-2 / 10 HP")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Reset" }));
    expect(activeSession(readDocument()).trackers[0].current).toBe(10);
    expect(scope.getByText("10 / 10 HP")).toBeInTheDocument();
  });

  it("accepts direct current edits below zero without clamping and ignores non-numeric input", async () => {
    const tracker = createTracker({
      id: "hero-2",
      name: "Hero",
      poolLabel: "HP",
      current: 5,
      max: 10,
    });
    const { readDocument } = renderWithDashboard(
      <HealthPanel />,
      documentWithTrackers(tracker),
    );
    await waitForLoad();

    const root = document.getElementById("item-hero-2") as HTMLElement;
    const input = within(root).getByLabelText("Current HP for Hero");
    expect(input).toHaveValue("5");

    fireEvent.change(input, { target: { value: "-7" } });
    expect(activeSession(readDocument()).trackers[0].current).toBe(-7);
    expect(within(root).getByText("-7 / 10 HP")).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "abc" } });
    expect(activeSession(readDocument()).trackers[0].current).toBe(-7);
    fireEvent.blur(input);
    expect(input).toHaveValue("-7");
  });

  it("clamps only the display bar to 0-100% and shows 0% for max 0", async () => {
    const zeroMax = createTracker({
      id: "zero-1",
      name: "Zero",
      poolLabel: "CHI",
      current: 0,
      max: 0,
    });
    const overMax = createTracker({
      id: "over-1",
      name: "Over",
      poolLabel: "HP",
      current: 30,
      max: 10,
    });
    const negative = createTracker({
      id: "neg-1",
      name: "Neg",
      poolLabel: "HP",
      current: -5,
      max: 10,
    });
    renderWithDashboard(
      <HealthPanel />,
      documentWithTrackers(zeroMax, overMax, negative),
    );
    await waitForLoad();

    const zeroBar = within(
      document.getElementById("item-zero-1") as HTMLElement,
    ).getByRole("progressbar");
    expect(zeroBar).toHaveAttribute("aria-valuenow", "0");
    expect((zeroBar.firstElementChild as HTMLElement).style.width).toBe("0%");

    const overBar = within(
      document.getElementById("item-over-1") as HTMLElement,
    ).getByRole("progressbar");
    expect(overBar).toHaveAttribute("aria-valuenow", "100");
    expect((overBar.firstElementChild as HTMLElement).style.width).toBe("100%");

    const negativeBar = within(
      document.getElementById("item-neg-1") as HTMLElement,
    ).getByRole("progressbar");
    expect(negativeBar).toHaveAttribute("aria-valuenow", "0");
    expect((negativeBar.firstElementChild as HTMLElement).style.width).toBe("0%");
    expect(
      within(document.getElementById("item-neg-1") as HTMLElement).getByText(
        "-5 / 10 HP",
      ),
    ).toBeInTheDocument();
  });

  it("edits all tracker fields in the modal and validates invalid values", async () => {
    const tracker = createTracker({
      id: "edit-1",
      name: "Old Name",
      poolLabel: "HP",
      current: 5,
      max: 10,
      step: 1,
      note: "Old note",
    });
    const { readDocument } = renderWithDashboard(
      <HealthPanel />,
      documentWithTrackers(tracker),
    );
    await waitForLoad();

    const root = document.getElementById("item-edit-1") as HTMLElement;
    fireEvent.click(within(root).getByRole("button", { name: "Edit" }));
    let dialog = screen.getByRole("dialog", { name: "Edit tracker" });
    let scope = within(dialog);
    expect(scope.getByLabelText("Name")).toHaveValue("Old Name");
    expect(scope.getByLabelText("Pool label")).toHaveValue("HP");
    expect(scope.getByLabelText("Current")).toHaveValue("5");
    expect(scope.getByLabelText("Max")).toHaveValue("10");
    expect(scope.getByLabelText("Step")).toHaveValue("1");
    expect(scope.getByLabelText("Note")).toHaveValue("Old note");

    fireEvent.change(scope.getByLabelText("Name"), { target: { value: "   " } });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));
    expect(scope.getByRole("alert")).toHaveTextContent(/name/i);
    expect(activeSession(readDocument()).trackers[0].name).toBe("Old Name");

    fireEvent.change(scope.getByLabelText("Name"), { target: { value: "New Name" } });
    fireEvent.change(scope.getByLabelText("Max"), { target: { value: "-1" } });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));
    expect(scope.getByRole("alert")).toHaveTextContent(/max/i);
    expect(activeSession(readDocument()).trackers[0].max).toBe(10);

    fireEvent.change(scope.getByLabelText("Max"), { target: { value: "20" } });
    fireEvent.change(scope.getByLabelText("Step"), { target: { value: "0" } });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));
    expect(scope.getByRole("alert")).toHaveTextContent(/step/i);
    expect(activeSession(readDocument()).trackers[0].step).toBe(1);

    fireEvent.change(scope.getByLabelText("Step"), { target: { value: "2" } });
    fireEvent.change(scope.getByLabelText("Current"), {
      target: { value: "twenty" },
    });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));
    expect(scope.getByRole("alert")).toHaveTextContent(/current/i);
    expect(activeSession(readDocument()).trackers[0].current).toBe(5);

    fireEvent.change(scope.getByLabelText("Pool label"), {
      target: { value: "Stamina" },
    });
    fireEvent.change(scope.getByLabelText("Current"), { target: { value: "-4" } });
    fireEvent.change(scope.getByLabelText("Note"), {
      target: { value: "Poisoned" },
    });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(activeSession(readDocument()).trackers[0]).toMatchObject({
      id: "edit-1",
      name: "New Name",
      poolLabel: "Stamina",
      current: -4,
      max: 20,
      step: 2,
      note: "Poisoned",
    });
    expect(within(root).getByText("New Name")).toBeInTheDocument();
    expect(within(root).getByText("-4 / 20 Stamina")).toBeInTheDocument();
    expect(within(root).getByText("Poisoned")).toBeInTheDocument();

    fireEvent.click(within(root).getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit tracker" });
    scope = within(dialog);
    fireEvent.change(scope.getByLabelText("Name"), {
      target: { value: "Cancelled Name" },
    });
    fireEvent.click(scope.getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(activeSession(readDocument()).trackers[0].name).toBe("New Name");
  });

  it("opens the stat block only when the linked creature exists", async () => {
    const dragon = createCreature({ id: "dragon-1", name: "Dragon" });
    const linked = createTracker({
      id: "link-1",
      name: "Dragon HP",
      creatureId: "dragon-1",
    });
    const orphan = createTracker({
      id: "link-2",
      name: "Orphan HP",
      creatureId: "missing-1",
    });
    const plain = createTracker({ id: "link-3", name: "Plain HP" });
    const { readDocument } = renderWithDashboard(
      <HealthPanel />,
      withCreatures(
        documentWithTrackers(linked, orphan, plain),
        dragon,
      ),
    );
    await waitForLoad();

    const linkedRoot = document.getElementById("item-link-1") as HTMLElement;
    fireEvent.click(
      within(linkedRoot).getByRole("button", { name: "Open stat block" }),
    );
    const documentAfter = readDocument();
    expect(activeSession(documentAfter).openCreatureIds).toEqual(["dragon-1"]);
    expect(activeSession(documentAfter).activeCreatureTabId).toBe("dragon-1");

    const orphanRoot = document.getElementById("item-link-2") as HTMLElement;
    expect(
      within(orphanRoot).queryByRole("button", { name: "Open stat block" }),
    ).not.toBeInTheDocument();

    const plainRoot = document.getElementById("item-link-3") as HTMLElement;
    expect(
      within(plainRoot).queryByRole("button", { name: "Open stat block" }),
    ).not.toBeInTheDocument();
  });

  it("removes only the selected tracker and allows duplicate names", async () => {
    const first = createTracker({ id: "dup-1", name: "Goblin", current: 7, max: 7 });
    const second = createTracker({ id: "dup-2", name: "Goblin", current: 4, max: 4 });
    const { readDocument } = renderWithDashboard(
      <>
        <HealthSidebarPanel onClose={() => {}} />
        <HealthPanel />
      </>,
      documentWithTrackers(first, second),
    );
    await waitForLoad();

    const root = document.getElementById("item-dup-1") as HTMLElement;
    fireEvent.click(within(root).getByRole("button", { name: "Remove" }));

    const remaining = activeSession(readDocument()).trackers;
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe("dup-2");
    expect(document.getElementById("item-dup-1")).toBeNull();
    expect(document.getElementById("item-dup-2")).not.toBeNull();

    fireEvent.change(screen.getByLabelText("Tracker name"), {
      target: { value: "Goblin" },
    });
    fireEvent.change(screen.getByLabelText("Max HP"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Add tracker" }));

    const all = activeSession(readDocument()).trackers;
    expect(all).toHaveLength(2);
    expect(all.filter((tracker) => tracker.name === "Goblin")).toHaveLength(2);
  });

  it("renders health panel in order with an empty hint and adds a tracker from the modal", async () => {
    const { readDocument } = renderWithDashboard(<HealthPanel />, createEmptyDocument());
    await waitForLoad();

    const panel = screen.getByRole("complementary", { name: "Health trackers" });
    expect(within(panel).getByRole("heading", { name: "Health" })).toBeInTheDocument();
    expect(within(panel).getByText(/no health trackers/i)).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole("button", { name: "+ Tracker" }));
    const dialog = screen.getByRole("dialog", { name: "Add tracker" });
    const scope = within(dialog);
    expect(scope.getByLabelText("Pool label")).toHaveValue("HP");
    expect(scope.getByLabelText("Step")).toHaveValue("1");

    fireEvent.change(scope.getByLabelText("Name"), { target: { value: "Mage" } });
    fireEvent.change(scope.getByLabelText("Pool label"), {
      target: { value: "Mana" },
    });
    fireEvent.change(scope.getByLabelText("Current"), { target: { value: "8" } });
    fireEvent.change(scope.getByLabelText("Max"), { target: { value: "8" } });
    fireEvent.change(scope.getByLabelText("Step"), { target: { value: "4" } });
    fireEvent.change(scope.getByLabelText("Note"), {
      target: { value: "Arcane focus" },
    });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(activeSession(readDocument()).trackers).toHaveLength(1);
    expect(activeSession(readDocument()).trackers[0]).toMatchObject({
      name: "Mage",
      poolLabel: "Mana",
      current: 8,
      max: 8,
      step: 4,
      note: "Arcane focus",
    });

    expect(screen.getByText("Mage")).toBeInTheDocument();
  });

  it("renders tracker cards in document order", async () => {
    const first = createTracker({ id: "order-1", name: "First" });
    const second = createTracker({ id: "order-2", name: "Second" });
    renderWithDashboard(
      <HealthPanel />,
      documentWithTrackers(first, second),
    );
    await waitForLoad();

    const panel = screen.getByRole("complementary", { name: "Health trackers" });
    const cards = panel.querySelectorAll("article");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveAttribute("id", "item-order-1");
    expect(cards[1]).toHaveAttribute("id", "item-order-2");
  });
});
