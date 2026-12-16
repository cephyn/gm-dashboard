import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installMatchMedia } from "../test/matchMedia";
import { renderWithDashboard } from "../test/renderWithDashboard";
import { DashboardProvider } from "./DashboardContext";
import { DashboardShell } from "./DashboardShell";
import {
  activeSession,
  activeWorkspace,
  createCreature,
  createEmptyDocument,
  createRandomTable,
  createTimer,
  createTracker,
  createWorkspace,
} from "./document";
import { FEATURE_REGISTRY, getFeature, type FeatureId } from "./featureRegistry";
import type { LoadResult, StorageAdapter } from "./storage";
import type { AppDocument } from "./types";

const SEARCH_LABEL = "Search tables, creatures, and active items";

afterEach(() => {
  vi.useRealTimers();
});

function zoneElement(zone: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(`.zone--${zone}`);
  if (element === null) {
    throw new Error(`Missing zone ${zone}`);
  }
  return element;
}

function sidebarElement(): HTMLElement {
  return screen.getByRole("complementary", { name: "Dashboard sidebar" });
}

function sampleDocument(): AppDocument {
  const document = createEmptyDocument();
  document.library.tables = [
    createRandomTable({
      id: "table-1",
      name: "Loot Table",
      description: "Treasure",
      entries: [{ id: "entry-1", text: "Gold", weight: 1 }],
    }),
  ];
  document.library.creatures = [
    createCreature({ id: "goblin-1", name: "Goblin", system: "Generic", maxHp: 9 }),
  ];
  activeSession(document).timers = [
    createTimer({ id: "timer-1", name: "Round Timer", durationMs: 60_000 }),
  ];
  activeSession(document).trackers = [
    createTracker({ id: "tracker-1", name: "Party Pool", current: 10, max: 10 }),
  ];
  return document;
}

describe("DashboardShell", () => {
  it("renders the empty state with search, feature buttons, and empty hints", async () => {
    renderWithDashboard(<DashboardShell />, createEmptyDocument());
    await screen.findByLabelText(SEARCH_LABEL);
    const sidebar = sidebarElement();

    expect(within(sidebar).getByRole("button", { name: "Timer" })).toBeInTheDocument();
    expect(
      within(sidebar).getByRole("button", { name: "Health Tracker" }),
    ).toBeInTheDocument();
    expect(
      within(sidebar).getByRole("button", { name: "Random Table" }),
    ).toBeInTheDocument();
    expect(within(sidebar).getByRole("button", { name: "Creature" })).toBeInTheDocument();

    expect(
      screen.getByText("No timers yet. Use + Timer to add one."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No active tables. Add one from the sidebar."),
    ).toBeInTheDocument();
    expect(screen.getByText(/no health trackers yet/i)).toBeInTheDocument();
    expect(within(sidebar).getByText(/select a feature/i)).toBeInTheDocument();

    expect(
      screen.queryByRole("region", { name: "Creature stat blocks" }),
    ).not.toBeInTheDocument();
    expect(zoneElement("drawer")).toBeEmptyDOMElement();
  });

  it("searches grouped results and acts on tables, creatures, timers, and trackers", async () => {
    const initial = sampleDocument();
    const { readDocument } = renderWithDashboard(<DashboardShell />, initial);
    const input = await screen.findByLabelText(SEARCH_LABEL);

    fireEvent.change(input, { target: { value: "Loot" } });
    const tableGroup = screen.getByRole("region", { name: "Random Table" });
    fireEvent.click(within(tableGroup).getByRole("button", { name: /Loot Table/ }));
    expect(
      within(zoneElement("main")).getByTestId("table-tile-table-1"),
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "Goblin" } });
    const creatureGroup = screen.getByRole("region", { name: "Creature" });
    fireEvent.click(within(creatureGroup).getByRole("button", { name: /Goblin/ }));
    const drawer = screen.getByRole("region", { name: "Creature stat blocks" });
    expect(within(drawer).getByRole("tab", { name: "Goblin" })).toBeInTheDocument();

    const scrollMock = vi.mocked(Element.prototype.scrollIntoView);
    scrollMock.mockClear();
    const beforeReveal = readDocument();

    fireEvent.change(input, { target: { value: "Round" } });
    vi.useFakeTimers();
    fireEvent.click(
      within(screen.getByRole("region", { name: "Timer" })).getByRole("button", {
        name: /Round Timer/,
      }),
    );
    const timerItem = document.getElementById("item-timer-1");
    expect(timerItem).not.toBeNull();
    expect(timerItem).toHaveClass("flash");
    expect(scrollMock).toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(timerItem).not.toHaveClass("flash");
    vi.useRealTimers();

    fireEvent.change(input, { target: { value: "Party" } });
    fireEvent.click(
      within(screen.getByRole("region", { name: "Health Tracker" })).getByRole(
        "button",
        { name: /Party Pool/ },
      ),
    );
    const trackerItem = document.getElementById("item-tracker-1");
    expect(trackerItem).not.toBeNull();
    expect(trackerItem).toHaveClass("flash");
    expect(readDocument()).toEqual(beforeReveal);

    fireEvent.change(input, { target: { value: "Loot" } });
    expect(screen.getByRole("region", { name: "Random Table" })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("");
    expect(
      screen.queryByRole("region", { name: "Random Table" }),
    ).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "   " } });
    expect(document.querySelectorAll(".search-group")).toHaveLength(0);
    expect(screen.queryByText("No matches.")).not.toBeInTheDocument();
  });

  it("reveals the existing tile when a search result for an active table is clicked", async () => {
    const initial = sampleDocument();
    activeSession(initial).activeTableIds = ["table-1"];
    const { readDocument } = renderWithDashboard(<DashboardShell />, initial);
    const input = await screen.findByLabelText(SEARCH_LABEL);
    const scrollMock = vi.mocked(Element.prototype.scrollIntoView);
    scrollMock.mockClear();
    const beforeClick = readDocument();

    fireEvent.change(input, { target: { value: "Loot" } });
    vi.useFakeTimers();
    fireEvent.click(
      within(screen.getByRole("region", { name: "Random Table" })).getByRole(
        "button",
        { name: /Loot Table/ },
      ),
    );
    const tile = document.getElementById("item-table-1");
    expect(tile).not.toBeNull();
    expect(tile).toBe(screen.getByTestId("table-tile-table-1"));
    expect(tile).toHaveClass("flash");
    expect(scrollMock).toHaveBeenCalled();
    expect(readDocument()).toEqual(beforeClick);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(tile).not.toHaveClass("flash");
    vi.useRealTimers();
  });

  it("groups search results by feature label in registry order", async () => {
    const document = createEmptyDocument();
    document.library.tables = [createRandomTable({ id: "t1", name: "Goblin Loot" })];
    document.library.creatures = [createCreature({ id: "c1", name: "Goblin" })];
    activeSession(document).timers = [createTimer({ id: "ti1", name: "Goblin Timer" })];
    activeSession(document).trackers = [createTracker({ id: "tr1", name: "Goblin HP" })];
    renderWithDashboard(<DashboardShell />, document);
    const input = await screen.findByLabelText(SEARCH_LABEL);

    fireEvent.change(input, { target: { value: "goblin" } });
    const sidebar = sidebarElement();
    const headings = within(sidebar)
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      "Timer",
      "Health Tracker",
      "Random Table",
      "Creature",
    ]);
    const groups = within(sidebar).getAllByRole("region");
    expect(groups.map((group) => group.getAttribute("aria-label"))).toEqual([
      "Workspace controls",
      "Timer",
      "Health Tracker",
      "Random Table",
      "Creature",
    ]);
  });

  it("opens feature panels inline, toggles the active button, and closes with Close panel", async () => {
    renderWithDashboard(<DashboardShell />, createEmptyDocument());
    await screen.findByLabelText(SEARCH_LABEL);
    const sidebar = sidebarElement();
    const timerButton = within(sidebar).getByRole("button", { name: "Timer" });

    expect(timerButton).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(timerButton);
    expect(timerButton).toHaveAttribute("aria-pressed", "true");
    expect(within(sidebar).getByRole("heading", { name: "Timer" })).toBeInTheDocument();

    fireEvent.click(timerButton);
    expect(timerButton).toHaveAttribute("aria-pressed", "false");
    expect(
      within(sidebar).queryByRole("heading", { name: "Timer" }),
    ).not.toBeInTheDocument();

    fireEvent.click(timerButton);
    fireEvent.click(within(sidebar).getByRole("button", { name: "Close panel" }));
    expect(
      within(sidebar).queryByRole("heading", { name: "Timer" }),
    ).not.toBeInTheDocument();
  });

  it("adds a timer from the sidebar form and removes it from the top strip", async () => {
    const { readDocument } = renderWithDashboard(
      <DashboardShell />,
      createEmptyDocument(),
    );
    await screen.findByLabelText(SEARCH_LABEL);
    const sidebar = sidebarElement();

    fireEvent.click(within(sidebar).getByRole("button", { name: "Timer" }));
    fireEvent.change(within(sidebar).getByLabelText("Timer name"), {
      target: { value: "Round" },
    });
    fireEvent.change(within(sidebar).getByLabelText("Minutes"), {
      target: { value: "1" },
    });
    fireEvent.change(within(sidebar).getByLabelText("Seconds"), {
      target: { value: "0" },
    });
    fireEvent.click(within(sidebar).getByRole("button", { name: "Add timer" }));

    const top = zoneElement("top");
    expect(within(top).getByRole("heading", { name: "Round" })).toBeInTheDocument();
    expect(activeSession(readDocument()).timers).toHaveLength(1);

    fireEvent.click(within(top).getByRole("button", { name: "Remove" }));
    expect(
      within(top).queryByRole("heading", { name: "Round" }),
    ).not.toBeInTheDocument();
    expect(activeSession(readDocument()).timers).toHaveLength(0);
  });

  it("adds a tracker from the sidebar form and removes it from the right panel", async () => {
    const { readDocument } = renderWithDashboard(
      <DashboardShell />,
      createEmptyDocument(),
    );
    await screen.findByLabelText(SEARCH_LABEL);
    const sidebar = sidebarElement();

    fireEvent.click(within(sidebar).getByRole("button", { name: "Health Tracker" }));
    fireEvent.change(within(sidebar).getByLabelText("Tracker name"), {
      target: { value: "Party" },
    });
    fireEvent.change(within(sidebar).getByLabelText("Max HP"), {
      target: { value: "20" },
    });
    fireEvent.click(within(sidebar).getByRole("button", { name: "Add tracker" }));

    const right = zoneElement("right");
    expect(within(right).getByRole("heading", { name: "Party" })).toBeInTheDocument();
    expect(activeSession(readDocument()).trackers).toHaveLength(1);

    fireEvent.click(within(right).getByRole("button", { name: "Remove" }));
    expect(
      within(right).queryByRole("heading", { name: "Party" }),
    ).not.toBeInTheDocument();
    expect(activeSession(readDocument()).trackers).toHaveLength(0);
  });

  it("adds and removes a table tile while keeping the library entry", async () => {
    const document = createEmptyDocument();
    document.library.tables = [
      createRandomTable({ id: "table-1", name: "Loot Table" }),
    ];
    renderWithDashboard(<DashboardShell />, document);
    await screen.findByLabelText(SEARCH_LABEL);
    const sidebar = sidebarElement();

    fireEvent.click(within(sidebar).getByRole("button", { name: "Random Table" }));
    fireEvent.click(
      within(sidebar).getByRole("button", { name: "Add Loot Table to main panel" }),
    );

    const main = zoneElement("main");
    expect(within(main).getByTestId("table-tile-table-1")).toBeInTheDocument();

    fireEvent.click(
      within(main).getByRole("button", { name: "Remove table Loot Table" }),
    );
    expect(within(main).queryByTestId("table-tile-table-1")).not.toBeInTheDocument();
    expect(
      within(sidebar).getByRole("button", { name: "Add Loot Table to main panel" }),
    ).toBeInTheDocument();
  });

  it("opens and closes a creature tab while keeping the library entry", async () => {
    const document = createEmptyDocument();
    document.library.creatures = [
      createCreature({ id: "goblin-1", name: "Goblin", maxHp: 9 }),
    ];
    renderWithDashboard(<DashboardShell />, document);
    await screen.findByLabelText(SEARCH_LABEL);
    const sidebar = sidebarElement();

    fireEvent.click(within(sidebar).getByRole("button", { name: "Creature" }));
    fireEvent.click(
      within(sidebar).getByRole("button", { name: "Open Goblin stat block" }),
    );

    const drawer = screen.getByRole("region", { name: "Creature stat blocks" });
    expect(within(drawer).getByRole("tab", { name: "Goblin" })).toBeInTheDocument();

    fireEvent.click(within(drawer).getByRole("button", { name: "Close Goblin" }));
    expect(
      screen.queryByRole("region", { name: "Creature stat blocks" }),
    ).not.toBeInTheDocument();
    expect(
      within(sidebar).getByRole("button", { name: "Open Goblin stat block" }),
    ).toBeInTheDocument();
  });

  it("hydrates all zones from a stored document and saves changes", async () => {
    const saved = sampleDocument();
    activeSession(saved).activeTableIds = ["table-1"];
    activeSession(saved).openCreatureIds = ["goblin-1"];
    activeSession(saved).activeCreatureTabId = "goblin-1";
    activeSession(saved).statBlockDrawerExpanded = true;
    const { storage } = renderWithDashboard(<DashboardShell />, saved);
    await screen.findByLabelText(SEARCH_LABEL);

    expect(
      within(zoneElement("top")).getByRole("heading", { name: "Round Timer" }),
    ).toBeInTheDocument();
    expect(
      within(zoneElement("main")).getByTestId("table-tile-table-1"),
    ).toBeInTheDocument();
    expect(
      within(zoneElement("right")).getByRole("heading", { name: "Party Pool" }),
    ).toBeInTheDocument();
    const drawer = screen.getByRole("region", { name: "Creature stat blocks" });
    expect(within(drawer).getByRole("tab", { name: "Goblin" })).toBeInTheDocument();
    expect(storage.saves).toHaveLength(0);

    fireEvent.click(
      screen.getByRole("button", { name: "Damage Party Pool by 1" }),
    );
    await waitFor(
      () => {
        expect(storage.saves.length).toBeGreaterThan(0);
      },
      { timeout: 2000 },
    );
    expect(
      activeSession(storage.saves[storage.saves.length - 1]).trackers[0].current,
    ).toBe(9);
  });

  it("resizes sidebar, top, right, and drawer panels and persists their sizes", async () => {
    const initial = sampleDocument();
    activeSession(initial).openCreatureIds = ["goblin-1"];
    activeSession(initial).activeCreatureTabId = "goblin-1";
    activeSession(initial).statBlockDrawerExpanded = true;
    activeSession(initial).panelSizes = {
      sidebarWidth: 240,
      topHeight: 120,
      rightWidth: 300,
      drawerHeight: 140,
    };
    const { readDocument } = renderWithDashboard(<DashboardShell />, initial);
    await screen.findByLabelText(SEARCH_LABEL);

    const shell = document.querySelector<HTMLElement>(".shell") as HTMLElement;
    expect(shell.style.getPropertyValue("--sidebar-width")).toBe("240px");
    expect(shell.style.getPropertyValue("--right-width")).toBe("300px");
    expect(zoneElement("top").style.height).toBe("120px");
    expect(zoneElement("drawer").style.height).toBe("140px");

    const sidebarHandle = screen.getByRole("separator", { name: "Resize sidebar" });
    const topHandle = screen.getByRole("separator", { name: "Resize top panel" });
    const rightHandle = screen.getByRole("separator", { name: "Resize right panel" });
    const drawerHandle = screen.getByRole("separator", { name: "Resize creature drawer" });
    expect(sidebarHandle).toHaveAttribute("aria-orientation", "vertical");
    expect(topHandle).toHaveAttribute("aria-orientation", "horizontal");

    fireEvent.pointerDown(sidebarHandle, { clientX: 240, pointerId: 1, button: 0 });
    fireEvent.pointerMove(sidebarHandle, { clientX: 300, pointerId: 1 });
    fireEvent.pointerUp(sidebarHandle, { clientX: 300, pointerId: 1 });
    expect(activeSession(readDocument()).panelSizes.sidebarWidth).toBe(300);
    expect(shell.style.getPropertyValue("--sidebar-width")).toBe("300px");

    fireEvent.keyDown(rightHandle, { key: "ArrowLeft" });
    expect(activeSession(readDocument()).panelSizes.rightWidth).toBe(316);

    fireEvent.pointerDown(topHandle, { clientY: 120, pointerId: 2, button: 0 });
    fireEvent.pointerMove(topHandle, { clientY: 150, pointerId: 2 });
    fireEvent.pointerUp(topHandle, { clientY: 150, pointerId: 2 });
    expect(activeSession(readDocument()).panelSizes.topHeight).toBe(150);
    expect(zoneElement("top").style.height).toBe("150px");

    fireEvent.pointerDown(drawerHandle, { clientY: 600, pointerId: 3, button: 0 });
    fireEvent.pointerMove(drawerHandle, { clientY: 560, pointerId: 3 });
    fireEvent.pointerUp(drawerHandle, { clientY: 560, pointerId: 3 });
    expect(activeSession(readDocument()).panelSizes.drawerHeight).toBe(180);
    expect(zoneElement("drawer").style.height).toBe("180px");
  });

  it("bounds the drawer resize to the middle container height", async () => {
    const initial = createEmptyDocument();
    initial.library.creatures = [createCreature({ id: "goblin-1", name: "Goblin" })];
    activeSession(initial).openCreatureIds = ["goblin-1"];
    activeSession(initial).activeCreatureTabId = "goblin-1";
    activeSession(initial).statBlockDrawerExpanded = true;
    activeSession(initial).panelSizes = { drawerHeight: 140 };
    const makeRect = (height: number): DOMRect =>
      ({
        x: 0,
        y: 0,
        width: 0,
        height,
        top: 0,
        right: 0,
        bottom: height,
        left: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    const rectSpy = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        const element = this as HTMLElement;
        if (element.classList.contains("workspace")) return makeRect(1000);
        if (element.classList.contains("workspace__middle")) return makeRect(500);
        return makeRect(0);
      });

    try {
      const { readDocument } = renderWithDashboard(<DashboardShell />, initial);
      await screen.findByLabelText(SEARCH_LABEL);
      const drawerHandle = screen.getByRole("separator", { name: "Resize creature drawer" });
      fireEvent.pointerDown(drawerHandle, { clientY: 600, pointerId: 1, button: 0 });
      fireEvent.pointerMove(drawerHandle, { clientY: 500, pointerId: 1 });
      fireEvent.pointerUp(drawerHandle, { clientY: 500, pointerId: 1 });
      expect(activeSession(readDocument()).panelSizes.drawerHeight).toBe(200);
      expect(zoneElement("drawer").style.height).toBe("200px");
    } finally {
      rectSpy.mockRestore();
    }
  });

  it("clamps panel sizes and hides the drawer resizer when the drawer is collapsed", async () => {
    const initial = createEmptyDocument();
    activeSession(initial).panelSizes = { sidebarWidth: 240, topHeight: 120 };
    const { readDocument } = renderWithDashboard(<DashboardShell />, initial);
    await screen.findByLabelText(SEARCH_LABEL);

    expect(
      screen.queryByRole("separator", { name: "Resize creature drawer" }),
    ).not.toBeInTheDocument();

    const sidebarHandle = screen.getByRole("separator", { name: "Resize sidebar" });
    fireEvent.pointerDown(sidebarHandle, { clientX: 240, pointerId: 1, button: 0 });
    fireEvent.pointerMove(sidebarHandle, { clientX: -500, pointerId: 1 });
    fireEvent.pointerUp(sidebarHandle, { clientX: -500, pointerId: 1 });
    expect(activeSession(readDocument()).panelSizes.sidebarWidth).toBe(160);

    const topHandle = screen.getByRole("separator", { name: "Resize top panel" });
    fireEvent.keyDown(topHandle, { key: "ArrowUp" });
    expect(activeSession(readDocument()).panelSizes.topHeight).toBe(104);
    for (let index = 0; index < 10; index += 1) {
      fireEvent.keyDown(topHandle, { key: "ArrowUp" });
    }
    expect(activeSession(readDocument()).panelSizes.topHeight).toBe(80);
  });

  it("orders the sidebar, top, main, right, and drawer zones", async () => {
    renderWithDashboard(<DashboardShell />, createEmptyDocument());
    await screen.findByLabelText(SEARCH_LABEL);
    const nodes = Array.from(
      document.querySelectorAll(
        ".sidebar, .zone--top, .zone--main, .zone--right, .zone--drawer",
      ),
    );
    expect(nodes.map((node) => node.className)).toEqual([
      "sidebar",
      "zone zone--top",
      "zone zone--main",
      "zone zone--right",
      "zone zone--drawer",
    ]);
  });

  it("shows Loading... while the storage load is pending", () => {
    const pendingStorage: StorageAdapter = {
      load: () => new Promise<LoadResult>(() => {}),
      save: async () => {},
    };
    render(
      <DashboardProvider storage={pendingStorage}>
        <DashboardShell />
      </DashboardProvider>,
    );
    expect(screen.getByText("Loading...")).toBeInTheDocument();
    expect(screen.queryByLabelText(SEARCH_LABEL)).not.toBeInTheDocument();
  });

  it("shows a load error alert and remains interactive", async () => {
    renderWithDashboard(<DashboardShell />, {
      status: "error",
      message: "Backup created",
    });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Backup created");

    const sidebar = sidebarElement();
    fireEvent.click(within(sidebar).getByRole("button", { name: "Timer" }));
    expect(
      within(sidebar).getByRole("button", { name: "Add timer" }),
    ).toBeInTheDocument();
  });

  it("applies the active workspace theme and updates it on select and workspace changes", async () => {
    const initial = createEmptyDocument();
    const first = activeWorkspace(initial);
    first.theme = "fantasy";
    const second = createWorkspace({ id: "ws-2", name: "Sci-fi", theme: "sci-fi" });
    initial.workspaces.push(second);
    renderWithDashboard(<DashboardShell />, initial);
    await screen.findByLabelText(SEARCH_LABEL);

    const shell = document.querySelector<HTMLElement>(".shell") as HTMLElement;
    expect(shell).toHaveAttribute("data-theme", "fantasy");

    fireEvent.change(screen.getByRole("combobox", { name: "Theme" }), {
      target: { value: "modern" },
    });
    expect(shell).toHaveAttribute("data-theme", "modern");

    fireEvent.change(screen.getByRole("combobox", { name: "Workspace" }), {
      target: { value: second.id },
    });
    expect(shell).toHaveAttribute("data-theme", "sci-fi");
  });

  it("uses Default for a workspace with no stored or unknown theme", async () => {
    const first = createEmptyDocument();
    renderWithDashboard(<DashboardShell />, first);
    await screen.findByLabelText(SEARCH_LABEL);
    const shell = document.querySelector<HTMLElement>(".shell") as HTMLElement;
    expect(shell).toHaveAttribute("data-theme", "default");
    cleanup();

    const second = createEmptyDocument();
    activeWorkspace(second).theme = "horror" as never;
    renderWithDashboard(<DashboardShell />, second);
    await screen.findByLabelText(SEARCH_LABEL);
    expect(document.querySelector(".shell")).toHaveAttribute("data-theme", "default");
  });

  it("keeps auto-sized panel heights when the theme changes", async () => {
    const initial = createEmptyDocument();
    activeSession(initial).timers = [createTimer({ id: "timer-1", name: "Round Timer" })];
    initial.library.creatures = [createCreature({ id: "goblin-1", name: "Goblin" })];
    activeSession(initial).openCreatureIds = ["goblin-1"];
    activeSession(initial).activeCreatureTabId = "goblin-1";
    activeSession(initial).statBlockDrawerExpanded = true;
    const makeRect = (height: number): DOMRect =>
      ({
        x: 0,
        y: 0,
        width: 0,
        height,
        top: 0,
        right: 0,
        bottom: height,
        left: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    const rectSpy = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        const element = this as HTMLElement;
        const theme = document.querySelector(".shell")?.getAttribute("data-theme") ?? "default";
        if (element.classList.contains("zone--top")) {
          const fixed = Number.parseFloat(element.style.height);
          return makeRect(Number.isFinite(fixed) ? fixed : theme === "default" ? 118 : 193);
        }
        if (element.classList.contains("zone--drawer")) {
          const fixed = Number.parseFloat(element.style.height);
          return makeRect(Number.isFinite(fixed) ? fixed : theme === "default" ? 160 : 220);
        }
        return makeRect(0);
      });

    try {
      const { readDocument } = renderWithDashboard(<DashboardShell />, initial);
      await screen.findByLabelText(SEARCH_LABEL);
      const shell = document.querySelector<HTMLElement>(".shell") as HTMLElement;
      const top = document.querySelector<HTMLElement>(".zone--top") as HTMLElement;
      const drawer = document.querySelector<HTMLElement>(".zone--drawer") as HTMLElement;
      expect(top.style.height).toBe("");
      expect(drawer.style.height).toBe("");

      fireEvent.change(screen.getByRole("combobox", { name: "Theme" }), {
        target: { value: "sci-fi" },
      });

      expect(shell).toHaveAttribute("data-theme", "sci-fi");
      expect(top.style.height).toBe("118px");
      expect(drawer.style.height).toBe("160px");
      expect(activeSession(readDocument()).panelSizes).toEqual({
        topHeight: 118,
        drawerHeight: 160,
      });
    } finally {
      rectSpy.mockRestore();
    }
  });

  it("applies workspace color mode and updates it on pill and workspace changes", async () => {
    const initial = createEmptyDocument();
    const firstId = activeWorkspace(initial).id;
    activeWorkspace(initial).colorMode = "dark";
    const second = createWorkspace({ id: "ws-2", name: "Day", colorMode: "light" });
    initial.workspaces.push(second);
    const { readDocument } = renderWithDashboard(<DashboardShell />, initial);
    await screen.findByLabelText(SEARCH_LABEL);

    const shell = document.querySelector<HTMLElement>(".shell") as HTMLElement;
    expect(shell).toHaveAttribute("data-color-mode", "dark");

    fireEvent.click(screen.getByRole("switch", { name: "Dark mode" }));
    expect(shell).toHaveAttribute("data-color-mode", "light");
    expect(activeWorkspace(readDocument()).colorMode).toBe("light");

    fireEvent.change(screen.getByRole("combobox", { name: "Workspace" }), {
      target: { value: second.id },
    });
    expect(shell).toHaveAttribute("data-color-mode", "light");

    fireEvent.click(screen.getByRole("switch", { name: "Dark mode" }));
    expect(shell).toHaveAttribute("data-color-mode", "dark");
    expect(activeWorkspace(readDocument()).colorMode).toBe("dark");

    fireEvent.change(screen.getByRole("combobox", { name: "Theme" }), {
      target: { value: "fantasy" },
    });
    expect(shell).toHaveAttribute("data-color-mode", "dark");

    fireEvent.change(screen.getByRole("combobox", { name: "Workspace" }), {
      target: { value: firstId },
    });
    expect(shell).toHaveAttribute("data-color-mode", "light");
  });

  it("follows the system mode for a workspace without a stored mode", async () => {
    const media = installMatchMedia(true);
    try {
      const { readDocument } = renderWithDashboard(<DashboardShell />, createEmptyDocument());
      await screen.findByLabelText(SEARCH_LABEL);
      const shell = document.querySelector<HTMLElement>(".shell") as HTMLElement;
      const modeSwitch = screen.getByRole("switch", { name: "Dark mode" });
      expect(shell).toHaveAttribute("data-color-mode", "dark");
      expect(modeSwitch).toHaveAttribute("aria-checked", "true");

      act(() => media.setDark(false));
      expect(shell).toHaveAttribute("data-color-mode", "light");
      expect(modeSwitch).toHaveAttribute("aria-checked", "false");

      act(() => media.setDark(true));
      expect(shell).toHaveAttribute("data-color-mode", "dark");
      expect(modeSwitch).toHaveAttribute("aria-checked", "true");

      fireEvent.click(modeSwitch);
      expect(shell).toHaveAttribute("data-color-mode", "light");
      expect(modeSwitch).toHaveAttribute("aria-checked", "false");
      expect(activeWorkspace(readDocument()).colorMode).toBe("light");

      act(() => media.setDark(false));
      act(() => media.setDark(true));
      expect(shell).toHaveAttribute("data-color-mode", "light");
      expect(modeSwitch).toHaveAttribute("aria-checked", "false");
    } finally {
      media.restore();
    }
  });
});

describe("featureRegistry", () => {
  it("defines features in menu order with zones and throws on an unknown id", () => {
    expect(
      FEATURE_REGISTRY.map((feature) => ({
        label: feature.label,
        zone: feature.zone,
      })),
    ).toEqual([
      { label: "Timer", zone: "top" },
      { label: "Health Tracker", zone: "right" },
      { label: "Random Table", zone: "main" },
      { label: "Creature", zone: "drawer" },
    ]);
    expect(getFeature("timers").label).toBe("Timer");
    expect(() => getFeature("unknown" as FeatureId)).toThrow(/unknown/i);
  });
});
