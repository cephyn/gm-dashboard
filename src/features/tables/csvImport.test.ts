import { describe, expect, it } from "vitest";
import { parseTableCsv } from "./csvImport";

function sequentialIds(prefix = "e") {
  let count = 0;
  return () => `${prefix}${++count}`;
}

describe("parseTableCsv", () => {
  it("maps a headered text and weight CSV to a named table", () => {
    expect(
      parseTableCsv(
        "Forest Encounters.csv",
        "text,weight\nGoblin,2\nWolf,1",
        sequentialIds(),
      ),
    ).toEqual({
      name: "Forest Encounters",
      entries: [
        { id: "e1", text: "Goblin", weight: 2 },
        { id: "e2", text: "Wolf", weight: 1 },
      ],
    });
  });

  it("maps headerless single-column rows and skips blank rows", () => {
    expect(
      parseTableCsv("Loot.csv", "Goblin\n\nWolf", sequentialIds()),
    ).toEqual({
      name: "Loot",
      entries: [
        { id: "e1", text: "Goblin", weight: 1 },
        { id: "e2", text: "Wolf", weight: 1 },
      ],
    });
  });

  it("maps headerless text and weight rows and defaults empty weight", () => {
    const result = parseTableCsv(
      "Loot.csv",
      "Goblin,2\nWolf,",
      sequentialIds(),
    );
    expect(
      result.entries.map(({ text, weight }) => ({ text, weight })),
    ).toEqual([
      { text: "Goblin", weight: 2 },
      { text: "Wolf", weight: 1 },
    ]);
  });

  it("maps reordered header columns and ignores extra header columns", () => {
    const result = parseTableCsv(
      "Loot.csv",
      'weight,result,notes\n1,"Gold, shiny",ignored',
      sequentialIds(),
    );
    expect(
      result.entries.map(({ text, weight }) => ({ text, weight })),
    ).toEqual([{ text: "Gold, shiny", weight: 1 }]);
  });

  it("uses the first non-weight column as text when only weight is named", () => {
    const result = parseTableCsv(
      "Loot.csv",
      "label,weight\nGem,3",
      sequentialIds(),
    );
    expect(result.entries[0]).toMatchObject({ text: "Gem", weight: 3 });
  });

  it("treats a text alias plus numeric weight as data, not a header", () => {
    const result = parseTableCsv("Loot.csv", "result,1\nGem,2", sequentialIds());
    expect(
      result.entries.map(({ text, weight }) => ({ text, weight })),
    ).toEqual([
      { text: "result", weight: 1 },
      { text: "Gem", weight: 2 },
    ]);
  });

  it("rejects invalid weights, empty text, and missing entries", () => {
    expect(() =>
      parseTableCsv("Bad.csv", "text,weight\nGoblin,0"),
    ).toThrow(/Bad\.csv.*row 2.*weight/i);
    expect(() =>
      parseTableCsv("Bad.csv", "text,weight\n,1"),
    ).toThrow(/Bad\.csv.*row 2.*text/i);
    expect(() => parseTableCsv("Bad.csv", "text,weight")).toThrow(
      /no entries/i,
    );
  });

  it("rejects headerless rows with too many columns", () => {
    expect(() =>
      parseTableCsv("Bad.csv", "Goblin,2,extra"),
    ).toThrow(/header/i);
  });

  it("rejects invalid filenames", () => {
    expect(() => parseTableCsv("loot.txt", "Goblin")).toThrow(/\.csv/i);
  });
});
