import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installMatchMedia } from "../test/matchMedia";
import { renderWithDashboard } from "../test/renderWithDashboard";
import {
  activeSession,
  activeWorkspace,
  createEmptyDocument,
  createEmptySession,
  createRandomTable,
  createTracker,
  createWorkspace,
} from "./document";
import type { AppDocument } from "./types";
import { WorkspaceBar } from "./WorkspaceBar";

async function waitForLoad() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function documentWithSharedTable(): AppDocument {
  const document = createEmptyDocument();
  document.library.tables = [
    createRandomTable({
      id: "table-1",
      name: "Shared Table",
      description: "Shared library entry",
      entries: [{ id: "entry-1", text: "Gold", weight: 1 }],
    }),
  ];
  return document;
}

describe("WorkspaceBar", () => {
  it("renders workspace actions as icon-only buttons with tooltips", async () => {
    renderWithDashboard(<WorkspaceBar />, createEmptyDocument());
    await waitForLoad();

    for (const name of ["New blank", "Save as…", "Rename", "Delete"]) {
      const button = screen.getByRole("button", { name });
      expect(button).toHaveAttribute("title", name);
      expect(button).toHaveTextContent("");
      expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("renders workspace names and switches on select change", async () => {
    const document = documentWithSharedTable();
    const first = activeWorkspace(document);
    first.session.trackers = [
      createTracker({ id: "tracker-1", name: "Prep Pool", current: 3, max: 10 }),
    ];
    const second = createWorkspace({
      id: "workspace-2",
      name: "Combat",
      session: {
        ...createEmptySession(),
        trackers: [
          createTracker({ id: "tracker-2", name: "Combat Pool", current: 7, max: 10 }),
        ],
      },
    });
    document.workspaces.push(second);

    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    const select = screen.getByRole("combobox", {
      name: "Workspace",
    }) as HTMLSelectElement;
    expect(select.value).toBe(first.id);
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Default", "Combat"]);

    fireEvent.change(select, { target: { value: second.id } });

    expect(
      screen.getByRole("combobox", { name: "Workspace" }),
    ).toHaveValue(second.id);
    const next = readDocument();
    expect(next.activeWorkspaceId).toBe(second.id);
    expect(next.library).toEqual(document.library);
    expect(activeSession(next)).toEqual(second.session);
  });

  it("creates a new blank workspace and keeps the library", async () => {
    const document = documentWithSharedTable();
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "New blank" }));

    const next = readDocument();
    expect(next.workspaces).toHaveLength(2);
    const created = activeWorkspace(next);
    expect(created.name).toBe("Untitled workspace");
    expect(created.session).toEqual(createEmptySession());
    expect(next.library).toEqual(document.library);
    expect(
      screen.getByRole("combobox", { name: "Workspace" }),
    ).toHaveValue(created.id);
  });

  it("saves the current session as a named workspace", async () => {
    const document = documentWithSharedTable();
    activeSession(document).trackers = [
      createTracker({ id: "tracker-1", name: "Party Pool", current: 7, max: 10 }),
    ];
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Save as…" }));
    const dialog = screen.getByRole("dialog", { name: "Save workspace as" });

    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Workspace name is required.",
    );
    expect(readDocument().workspaces).toHaveLength(1);

    fireEvent.change(within(dialog).getByLabelText("Workspace name"), {
      target: { value: "Combat" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    const next = readDocument();
    expect(next.workspaces).toHaveLength(2);
    expect(activeWorkspace(next).name).toBe("Combat");
    expect(activeSession(next).trackers[0].current).toBe(7);
    expect(
      screen.queryByRole("dialog", { name: "Save workspace as" }),
    ).not.toBeInTheDocument();
  });

  it("renames the active workspace and validates the name", async () => {
    const document = documentWithSharedTable();
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    const dialog = screen.getByRole("dialog", { name: "Rename workspace" });
    const input = within(dialog).getByLabelText("Workspace name");
    expect(input).toHaveValue("Default");

    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Rename" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Workspace name is required.",
    );
    expect(activeWorkspace(readDocument()).name).toBe("Default");

    fireEvent.change(input, { target: { value: "Prep" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Rename" }));

    expect(activeWorkspace(readDocument()).name).toBe("Prep");
    expect(
      screen.queryByRole("dialog", { name: "Rename workspace" }),
    ).not.toBeInTheDocument();
  });

  it("deletes the active workspace after confirmation and blocks deleting the last one", async () => {
    const single = renderWithDashboard(<WorkspaceBar />, createEmptyDocument());
    await waitForLoad();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    single.unmount();

    const document = documentWithSharedTable();
    const neighbor = activeWorkspace(document);
    const second = createWorkspace({ id: "workspace-2", name: "Combat" });
    document.workspaces.push(second);
    document.activeWorkspaceId = second.id;

    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete workspace" });
    expect(
      within(dialog).getByText(
        'Delete workspace "Combat"? Its active tools and layout are removed. The library is not changed.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    const next = readDocument();
    expect(next.workspaces.map((workspace) => workspace.id)).toEqual([
      neighbor.id,
    ]);
    expect(next.activeWorkspaceId).toBe(neighbor.id);
    expect(next.library).toEqual(document.library);
    expect(
      screen.queryByRole("dialog", { name: "Delete workspace" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  });

  it("closes the name dialog on Cancel without dispatching", async () => {
    const document = documentWithSharedTable();
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Save as…" }));
    const dialog = screen.getByRole("dialog", { name: "Save workspace as" });
    fireEvent.change(within(dialog).getByLabelText("Workspace name"), {
      target: { value: "Combat" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(
      screen.queryByRole("dialog", { name: "Save workspace as" }),
    ).not.toBeInTheDocument();
    const next = readDocument();
    expect(next.workspaces).toHaveLength(1);
    expect(activeWorkspace(next).name).toBe("Default");
  });

  it("closes the delete confirmation on Cancel without removing the workspace", async () => {
    const document = documentWithSharedTable();
    const first = activeWorkspace(document);
    const second = createWorkspace({ id: "workspace-2", name: "Combat" });
    document.workspaces.push(second);
    document.activeWorkspaceId = second.id;
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete workspace" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(
      screen.queryByRole("dialog", { name: "Delete workspace" }),
    ).not.toBeInTheDocument();
    const next = readDocument();
    expect(next.workspaces.map((workspace) => workspace.id)).toEqual([
      first.id,
      second.id,
    ]);
    expect(next.activeWorkspaceId).toBe(second.id);
  });

  it("closes an open dialog on Escape", async () => {
    const document = documentWithSharedTable();
    const second = createWorkspace({ id: "workspace-2", name: "Combat" });
    document.workspaces.push(second);
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    expect(
      screen.getByRole("dialog", { name: "Rename workspace" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Rename workspace" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(
      screen.getByRole("dialog", { name: "Delete workspace" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Delete workspace" }),
    ).not.toBeInTheDocument();
    expect(readDocument().workspaces).toHaveLength(2);
  });

  it("renames the workspace targeted when the dialog opened", async () => {
    const document = documentWithSharedTable();
    const first = activeWorkspace(document);
    const second = createWorkspace({ id: "workspace-2", name: "Combat" });
    document.workspaces.push(second);
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    const dialog = screen.getByRole("dialog", { name: "Rename workspace" });
    const select = screen.getByRole("combobox", { name: "Workspace" });
    fireEvent.change(select, { target: { value: second.id } });
    fireEvent.change(within(dialog).getByLabelText("Workspace name"), {
      target: { value: "Prep" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Rename" }));

    const next = readDocument();
    expect(next.workspaces.find((workspace) => workspace.id === first.id)?.name).toBe("Prep");
    expect(next.workspaces.find((workspace) => workspace.id === second.id)?.name).toBe("Combat");
  });

  it("deletes the workspace targeted when the confirmation opened", async () => {
    const document = documentWithSharedTable();
    const second = createWorkspace({ id: "workspace-2", name: "Combat" });
    document.workspaces.push(second);
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete workspace" });
    const select = screen.getByRole("combobox", { name: "Workspace" });
    fireEvent.change(select, { target: { value: second.id } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    const next = readDocument();
    expect(next.workspaces.map((workspace) => workspace.id)).toEqual([second.id]);
    expect(next.activeWorkspaceId).toBe(second.id);
  });

  it("renders theme options and updates the active workspace theme", async () => {
    const document = documentWithSharedTable();
    const first = activeWorkspace(document);
    first.theme = "fantasy";
    const second = createWorkspace({
      id: "workspace-2",
      name: "Combat",
      theme: "sci-fi",
    });
    document.workspaces.push(second);
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    const themeSelect = screen.getByRole("combobox", { name: "Theme" }) as HTMLSelectElement;
    expect(
      within(themeSelect)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Default", "Fantasy", "Sci-fi", "Modern"]);
    expect(themeSelect.value).toBe("fantasy");

    fireEvent.change(themeSelect, { target: { value: "modern" } });
    expect(activeWorkspace(readDocument()).theme).toBe("modern");

    fireEvent.change(screen.getByRole("combobox", { name: "Workspace" }), {
      target: { value: second.id },
    });
    expect(
      (screen.getByRole("combobox", { name: "Theme" }) as HTMLSelectElement).value,
    ).toBe("sci-fi");
  });

  it("shows Default when the active workspace has no stored theme", async () => {
    renderWithDashboard(<WorkspaceBar />, createEmptyDocument());
    await waitForLoad();

    expect(screen.getByRole("combobox", { name: "Theme" })).toHaveValue("default");
  });

  it("renders a dark mode switch and toggles the active workspace mode", async () => {
    const document = documentWithSharedTable();
    const first = activeWorkspace(document);
    first.colorMode = "dark";
    const second = createWorkspace({ id: "workspace-2", name: "Combat" });
    document.workspaces.push(second);
    const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
    await waitForLoad();

    const modeSwitch = screen.getByRole("switch", { name: "Dark mode" });
    expect(modeSwitch).toHaveAttribute("aria-checked", "true");
    expect(modeSwitch).toHaveAttribute("title", "Switch to light mode");
    expect(modeSwitch.querySelectorAll("svg")).toHaveLength(2);
    expect(screen.getByRole("combobox", { name: "Theme" }).parentElement).toContainElement(
      modeSwitch,
    );

    fireEvent.click(modeSwitch);
    expect(activeWorkspace(readDocument()).colorMode).toBe("light");
    expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute(
      "title",
      "Switch to dark mode",
    );

    fireEvent.change(screen.getByRole("combobox", { name: "Theme" }), {
      target: { value: "fantasy" },
    });
    expect(activeWorkspace(readDocument()).colorMode).toBe("light");

    fireEvent.change(screen.getByRole("combobox", { name: "Workspace" }), {
      target: { value: second.id },
    });
    expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute(
      "aria-checked",
      "false",
    );

    fireEvent.click(screen.getByRole("switch", { name: "Dark mode" }));
    expect(activeWorkspace(readDocument()).colorMode).toBe("dark");
  });

  it("starts from system dark mode and stores an explicit light choice", async () => {
    const media = installMatchMedia(true);
    try {
      const document = documentWithSharedTable();
      const { readDocument } = renderWithDashboard(<WorkspaceBar />, document);
      await waitForLoad();

      const modeSwitch = screen.getByRole("switch", { name: "Dark mode" });
      expect(modeSwitch).toHaveAttribute("aria-checked", "true");

      fireEvent.click(modeSwitch);
      expect(activeWorkspace(readDocument()).colorMode).toBe("light");
      expect(screen.getByRole("switch", { name: "Dark mode" })).toHaveAttribute(
        "aria-checked",
        "false",
      );
    } finally {
      media.restore();
    }
  });
});
