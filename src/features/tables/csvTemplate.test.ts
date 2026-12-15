import { describe, expect, it } from "vitest";
import { parseTableCsv } from "./csvImport";
import {
  TABLE_CSV_TEMPLATE,
  TABLE_CSV_TEMPLATE_FILENAME,
  tableCsvTemplateHref,
} from "./csvTemplate";

describe("random table CSV template", () => {
  it("provides a header-only template with a table-ready filename", () => {
    expect(TABLE_CSV_TEMPLATE_FILENAME).toBe("My Table.csv");
    expect(TABLE_CSV_TEMPLATE).toBe("text,weight\n");
    const href = tableCsvTemplateHref();
    expect(href.startsWith("data:text/csv;charset=utf-8,")).toBe(true);
    expect(decodeURIComponent(href.slice(href.indexOf(",") + 1))).toBe(
      TABLE_CSV_TEMPLATE,
    );
  });

  it("imports a filled template row into the My Table table", () => {
    const filled = `${TABLE_CSV_TEMPLATE}Goblin,2\n`;
    const imported = parseTableCsv(
      TABLE_CSV_TEMPLATE_FILENAME,
      filled,
      () => "entry-1",
    );
    expect(imported).toEqual({
      name: "My Table",
      entries: [{ id: "entry-1", text: "Goblin", weight: 2 }],
    });
  });

  it("keeps the header-only template safe to import before filling rows", () => {
    expect(() =>
      parseTableCsv(TABLE_CSV_TEMPLATE_FILENAME, TABLE_CSV_TEMPLATE),
    ).toThrow(/no entries/i);
  });
});
