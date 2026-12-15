import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { activeSession, createEmptyDocument, createRandomTable } from "../../dashboard/document";
import type { AppDocument, RandomTable } from "../../dashboard/types";
import { renderWithDashboard } from "../../test/renderWithDashboard";
import { TableSidebarPanel } from "./TableSidebarPanel";
import { TableTiles } from "./TableTiles";

function documentWithTables(...tables: RandomTable[]): AppDocument {
  const document = createEmptyDocument();
  document.library.tables = tables;
  return document;
}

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

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Random tables", () => {
  it("creates a table from the sidebar editor with trimmed tags and split entries", async () => {
    const onClose = vi.fn();
    const { readDocument } = renderWithDashboard(
      <>
        <TableSidebarPanel onClose={onClose} />
        <TableTiles />
      </>,
      createEmptyDocument(),
    );
    await waitForLoad();

    expect(screen.getByText(/no tables/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "New table" }));
    const dialog = screen.getByRole("dialog", { name: "New table" });
    const scope = within(dialog);

    fireEvent.change(scope.getByLabelText("Table name"), {
      target: { value: "  Encounters  " },
    });
    fireEvent.change(scope.getByLabelText("Table description"), {
      target: { value: "  Forest encounters  " },
    });
    fireEvent.change(scope.getByLabelText("Tags, comma separated"), {
      target: { value: "  forest , , encounter ,  " },
    });

    fireEvent.change(scope.getByLabelText("Entry text"), {
      target: { value: "  Goblin  " },
    });
    fireEvent.change(scope.getByLabelText("Entry weight"), {
      target: { value: "2" },
    });

    fireEvent.click(scope.getByRole("button", { name: "Add entry" }));
    fireEvent.change(scope.getAllByLabelText("Entry text")[1], {
      target: { value: "Dragon" },
    });
    fireEvent.change(scope.getAllByLabelText("Entry weight")[1], {
      target: { value: "1" },
    });

    fireEvent.click(scope.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const tables = readDocument().library.tables;
    expect(tables).toHaveLength(1);
    expect(tables[0]).toMatchObject({
      name: "Encounters",
      description: "Forest encounters",
      tags: ["forest", "encounter"],
    });
    expect(
      tables[0].entries.map((entry) => ({
        text: entry.text,
        weight: entry.weight,
      })),
    ).toEqual([
      { text: "Goblin", weight: 2 },
      { text: "Dragon", weight: 1 },
    ]);
    expect(screen.getByText("Encounters")).toBeInTheDocument();
    expect(
      screen.queryByTestId(`table-tile-${tables[0].id}`),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("validates name, entries, entry text, and weight before saving", async () => {
    const { readDocument } = renderWithDashboard(
      <TableSidebarPanel onClose={() => {}} />,
      createEmptyDocument(),
    );
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "New table" }));
    const scope = within(screen.getByRole("dialog", { name: "New table" }));
    const save = () => fireEvent.click(scope.getByRole("button", { name: "Save" }));

    save();
    expect(scope.getByRole("alert")).toHaveTextContent(/name/i);
    expect(readDocument().library.tables).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Table name"), {
      target: { value: "Valid" },
    });
    fireEvent.click(scope.getByRole("button", { name: "Remove entry" }));
    save();
    expect(scope.getByRole("alert")).toHaveTextContent(/entry/i);
    expect(readDocument().library.tables).toHaveLength(0);

    fireEvent.click(scope.getByRole("button", { name: "Add entry" }));
    expect(scope.getByLabelText("Entry weight")).toHaveValue("1");
    save();
    expect(scope.getByRole("alert")).toHaveTextContent(/text/i);
    expect(readDocument().library.tables).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Entry text"), {
      target: { value: "Result" },
    });
    fireEvent.change(scope.getByLabelText("Entry weight"), {
      target: { value: "0" },
    });
    save();
    expect(scope.getByRole("alert")).toHaveTextContent(/weight/i);
    expect(readDocument().library.tables).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Entry weight"), {
      target: { value: "-1" },
    });
    save();
    expect(scope.getByRole("alert")).toHaveTextContent(/weight/i);
    expect(readDocument().library.tables).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Entry weight"), {
      target: { value: "1" },
    });
    save();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(readDocument().library.tables).toHaveLength(1);
  });

  it("adds a table to the main panel, rolls weighted entries, and removes the tile", async () => {
    const table = createRandomTable({
      id: "table-1",
      name: "Loot",
      description: "Treasure",
      tags: ["loot"],
      entries: [
        { id: "entry-1", text: "Gold coin", weight: 1 },
        { id: "entry-3", text: "Silver ring", weight: 1 },
        { id: "entry-2", text: "Empty chest", weight: 1 },
      ],
    });
    const { readDocument } = renderWithDashboard(
      <>
        <TableSidebarPanel onClose={() => {}} />
        <TableTiles />
      </>,
      documentWithTables(table),
    );
    await waitForLoad();

    expect(screen.getByText(/no active tables/i)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Add Loot to main panel" }),
    );

    const tile = screen.getByTestId("table-tile-table-1");
    expect(tile).toBeInTheDocument();
    expect(activeSession(readDocument()).activeTableIds).toEqual(["table-1"]);
    expect(within(tile).getByText("Loot")).toBeInTheDocument();
    expect(within(tile).getByText("Treasure")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Active" })).toBeDisabled();

    const roll = within(tile).getByRole("button", { name: "Roll" });
    expect(roll).toHaveAttribute("title", "Roll");
    expect(roll).toHaveTextContent("");
    expect(roll.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

    const random = vi.spyOn(Math, "random");
    random.mockReturnValue(0);
    fireEvent.click(roll);
    expect(within(tile).getByText("Gold coin")).toBeInTheDocument();
    const firstResult = activeSession(readDocument()).tableResults["table-1"];
    expect(firstResult).toMatchObject({
      entryId: "entry-1",
      text: "Gold coin",
    });
    expect(typeof firstResult.rolledAt).toBe("number");

    random.mockReturnValue(0.999);
    fireEvent.click(within(tile).getByRole("button", { name: "Roll again" }));
    expect(within(tile).getByText("Empty chest")).toBeInTheDocument();
    expect(within(tile).queryByText("Gold coin")).not.toBeInTheDocument();
    expect(activeSession(readDocument()).tableResults["table-1"]).toMatchObject({
      entryId: "entry-2",
      text: "Empty chest",
    });

    fireEvent.click(
      within(tile).getByRole("button", { name: "Remove table Loot" }),
    );
    expect(screen.queryByTestId("table-tile-table-1")).not.toBeInTheDocument();
    expect(readDocument().library.tables).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Add Loot to main panel" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/no active tables/i)).toBeInTheDocument();
  });

  it("does not duplicate an active table and marks its sidebar button Active", async () => {
    const table = createRandomTable({
      id: "dup-table",
      name: "Weather",
      entries: [{ id: "w1", text: "Rain", weight: 1 }],
    });
    const document = documentWithTables(table);
    activeSession(document).activeTableIds = ["dup-table"];
    const { readDocument } = renderWithDashboard(
      <>
        <TableSidebarPanel onClose={() => {}} />
        <TableTiles />
      </>,
      document,
    );
    await waitForLoad();

    expect(screen.getAllByTestId("table-tile-dup-table")).toHaveLength(1);
    const activeButton = screen.getByRole("button", { name: "Active" });
    expect(activeButton).toBeDisabled();
    fireEvent.click(activeButton);
    expect(screen.getAllByTestId("table-tile-dup-table")).toHaveLength(1);
    expect(activeSession(readDocument()).activeTableIds).toEqual(["dup-table"]);
  });

  it("asks for confirmation before deleting a table and clears its active tile and result", async () => {
    const keep = createRandomTable({
      id: "keep-table",
      name: "Keep",
      entries: [{ id: "keep-1", text: "Stay", weight: 1 }],
    });
    const target = createRandomTable({
      id: "delete-table",
      name: "Delete Me",
      entries: [{ id: "del-1", text: "Gone", weight: 1 }],
    });
    const document = documentWithTables(keep, target);
    activeSession(document).activeTableIds = ["delete-table", "keep-table"];
    activeSession(document).tableResults = {
      "delete-table": {
        entryId: "del-1",
        text: "Old result",
        rolledAt: 123,
      },
    };
    const { readDocument } = renderWithDashboard(
      <>
        <TableSidebarPanel onClose={() => {}} />
        <TableTiles />
      </>,
      document,
    );
    await waitForLoad();

    expect(screen.getByTestId("table-tile-delete-table")).toBeInTheDocument();
    expect(screen.getByText("Old result")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete Delete Me" }));
    let dialog = screen.getByRole("dialog", { name: "Delete table" });
    expect(within(dialog).getByText(/Delete Me/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(readDocument().library.tables).toHaveLength(2);
    expect(screen.getByTestId("table-tile-delete-table")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete Delete Me" }));
    dialog = screen.getByRole("dialog", { name: "Delete table" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const after = readDocument();
    expect(after.library.tables.map((table) => table.id)).toEqual([
      "keep-table",
    ]);
    expect(activeSession(after).activeTableIds).toEqual(["keep-table"]);
    expect(activeSession(after).tableResults["delete-table"]).toBeUndefined();
    expect(
      screen.queryByTestId("table-tile-delete-table"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("table-tile-keep-table")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Edit Keep" }),
    ).toBeInTheDocument();
  });

  it("updates an active tile when the table is renamed", async () => {
    const table = createRandomTable({
      id: "edit-table",
      name: "Old Name",
      description: "Old description",
      tags: ["one", "two"],
      entries: [{ id: "edit-entry", text: "Result", weight: 3 }],
    });
    const document = documentWithTables(table);
    activeSession(document).activeTableIds = ["edit-table"];
    const { readDocument } = renderWithDashboard(
      <>
        <TableSidebarPanel onClose={() => {}} />
        <TableTiles />
      </>,
      document,
    );
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Edit Old Name" }));
    const dialog = screen.getByRole("dialog", { name: "Edit table" });
    const scope = within(dialog);
    expect(scope.getByLabelText("Table name")).toHaveValue("Old Name");
    expect(scope.getByLabelText("Table description")).toHaveValue(
      "Old description",
    );
    expect(scope.getByLabelText("Tags, comma separated")).toHaveValue(
      "one, two",
    );
    expect(scope.getByLabelText("Entry text")).toHaveValue("Result");
    expect(scope.getByLabelText("Entry weight")).toHaveValue("3");

    fireEvent.change(scope.getByLabelText("Table name"), {
      target: { value: "New Name" },
    });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(readDocument().library.tables[0].name).toBe("New Name");
    const tile = screen.getByTestId("table-tile-edit-table");
    expect(within(tile).getByText("New Name")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Edit New Name" }),
    ).toBeInTheDocument();
  });

  it("imports multiple CSV tables by filename and resets the file input", async () => {
    const { readDocument } = renderWithDashboard(
      <TableSidebarPanel onClose={() => {}} />,
      createEmptyDocument(),
    );
    await waitForLoad();

    const input = screen.getByLabelText("Import tables CSV file");
    selectCsvFiles(input, [
      makeCsvFile("Loot.csv", "text,weight\nGold,2"),
      makeCsvFile("Weather.csv", "Rain\nSun"),
    ]);

    await waitFor(() => expect(readDocument().library.tables).toHaveLength(2));
    const tables = readDocument().library.tables;
    expect(tables.map((table) => table.name)).toEqual(["Loot", "Weather"]);
    expect(
      tables[0].entries.map(({ text, weight }) => ({ text, weight })),
    ).toEqual([{ text: "Gold", weight: 2 }]);
    expect(
      tables[1].entries.map(({ text, weight }) => ({ text, weight })),
    ).toEqual([
      { text: "Rain", weight: 1 },
      { text: "Sun", weight: 1 },
    ]);
    expect(screen.getByRole("status")).toHaveTextContent("Imported 2 CSV files.");
    expect((input as HTMLInputElement).value).toBe("");
  });

  it("shows import errors and blocks the whole selection", async () => {
    const { readDocument } = renderWithDashboard(
      <TableSidebarPanel onClose={() => {}} />,
      createEmptyDocument(),
    );
    await waitForLoad();
    const input = screen.getByLabelText("Import tables CSV file");

    selectCsvFiles(input, [
      makeCsvFile("Good.csv", "Goblin"),
      makeCsvFile("Bad.csv", "text,weight\nGoblin,0"),
    ]);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Bad\.csv/i);
    expect(alert).toHaveTextContent(/row 2/i);
    expect(alert).toHaveTextContent(/weight/i);
    expect(readDocument().library.tables).toHaveLength(0);

    selectCsvFiles(input, [
      makeCsvFile("Loot.csv", "Gold"),
      makeCsvFile("loot.csv", "Gem"),
    ]);
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Multiple files use the table name "Loot"/i,
      ),
    );
    expect(readDocument().library.tables).toHaveLength(0);
  });

  it("asks before replacing or appending an existing table", async () => {
    const loot = createRandomTable({
      id: "loot-1",
      name: "Loot",
      description: "Old description",
      tags: ["old"],
      entries: [{ id: "old-1", text: "Old", weight: 1 }],
    });
    const document = documentWithTables(loot);
    activeSession(document).activeTableIds = ["loot-1"];
    activeSession(document).tableResults = {
      "loot-1": { entryId: "old-1", text: "Old", rolledAt: 123 },
    };
    const { readDocument } = renderWithDashboard(
      <>
        <TableSidebarPanel onClose={() => {}} />
        <TableTiles />
      </>,
      document,
    );
    await waitForLoad();
    const input = screen.getByLabelText("Import tables CSV file");

    selectCsvFiles(input, [makeCsvFile("loot.csv", "text,weight\nGem,2")]);
    let dialog = await screen.findByRole("dialog", {
      name: "Name already exists",
    });
    expect(within(dialog).getByLabelText("loot action")).toHaveValue("replace");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(readDocument().library.tables[0].entries).toHaveLength(1);
    expect(activeSession(readDocument()).tableResults["loot-1"].text).toBe("Old");

    selectCsvFiles(input, [makeCsvFile("loot.csv", "text,weight\nGem,2")]);
    dialog = await screen.findByRole("dialog", { name: "Name already exists" });
    fireEvent.change(within(dialog).getByLabelText("loot action"), {
      target: { value: "append" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Import" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    let imported = readDocument().library.tables[0];
    expect(imported).toMatchObject({
      id: "loot-1",
      name: "Loot",
      description: "Old description",
      tags: ["old"],
    });
    expect(imported.entries.map((entry) => entry.text)).toEqual(["Old", "Gem"]);
    expect(activeSession(readDocument()).tableResults["loot-1"].text).toBe("Old");

    selectCsvFiles(input, [makeCsvFile("loot.csv", "text,weight\nGem,2")]);
    dialog = await screen.findByRole("dialog", { name: "Name already exists" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Import" }));

    imported = readDocument().library.tables[0];
    expect(imported.id).toBe("loot-1");
    expect(imported.entries.map((entry) => entry.text)).toEqual(["Gem"]);
    expect(activeSession(readDocument()).activeTableIds).toEqual(["loot-1"]);
    expect(activeSession(readDocument()).tableResults).toEqual({});
    expect(screen.getByTestId("table-tile-loot-1")).toBeInTheDocument();
  });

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
});
