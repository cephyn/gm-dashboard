import { describe, expect, it } from "vitest";
import { nameFromCsvFilename, parseCsv } from "./csv";

describe("parseCsv", () => {
  it("parses BOM, CRLF, quoted commas, escaped quotes, and newlines", () => {
    const text =
      '\uFEFFtext,weight\r\n"Gold, shiny",2\r\n"Say ""hi""",1\r\n"Line 1\nLine 2",3';
    expect(parseCsv(text)).toEqual([
      { row: 1, cells: ["text", "weight"] },
      { row: 2, cells: ["Gold, shiny", "2"] },
      { row: 3, cells: ['Say "hi"', "1"] },
      { row: 4, cells: ["Line 1\nLine 2", "3"] },
    ]);
  });

  it("supports CR separators, keeps blank interior rows, and ignores a final newline", () => {
    expect(parseCsv("Goblin\r\r\nWolf\n")).toEqual([
      { row: 1, cells: ["Goblin"] },
      { row: 2, cells: [""] },
      { row: 3, cells: ["Wolf"] },
    ]);
  });

  it("rejects an unclosed quoted field", () => {
    expect(() => parseCsv('"open')).toThrow(/unclosed/i);
  });
});

describe("nameFromCsvFilename", () => {
  it("removes a case-insensitive .csv suffix and trims the name", () => {
    expect(nameFromCsvFilename("  Forest Encounters.CSV  ")).toBe(
      "Forest Encounters",
    );
  });

  it("rejects non-CSV files and empty names", () => {
    expect(() => nameFromCsvFilename("loot.txt")).toThrow(/\.csv/i);
    expect(() => nameFromCsvFilename(".csv")).toThrow(/name/i);
  });
});
