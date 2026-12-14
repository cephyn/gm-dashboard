import { describe, expect, it } from "vitest";
import { parseCreatureCsv } from "./csvImport";
import {
  CREATURE_CSV_TEMPLATE,
  CREATURE_CSV_TEMPLATE_FILENAME,
  creatureCsvTemplateHref,
} from "./csvTemplate";

describe("creature CSV template", () => {
  it("provides a header-only template with a library-ready filename", () => {
    expect(CREATURE_CSV_TEMPLATE_FILENAME).toBe("My Creatures.csv");
    expect(CREATURE_CSV_TEMPLATE).toBe(
      "name,system,tags,maxHp,notes,AC,Speed\n",
    );
    const href = creatureCsvTemplateHref();
    expect(href.startsWith("data:text/csv;charset=utf-8,")).toBe(true);
    expect(decodeURIComponent(href.slice(href.indexOf(",") + 1))).toBe(
      CREATURE_CSV_TEMPLATE,
    );
  });

  it("imports a filled template row into the My Creatures library", () => {
    const filled = `${CREATURE_CSV_TEMPLATE}Goblin,Generic,"goblinoid, forest",9,Sneaky,15,30 ft\n`;
    const imported = parseCreatureCsv(CREATURE_CSV_TEMPLATE_FILENAME, filled);
    expect(imported.library).toBe("My Creatures");
    expect(imported.creatures[0]).toMatchObject({
      name: "Goblin",
      library: "My Creatures",
      system: "Generic",
      tags: ["goblinoid", "forest"],
      maxHp: 9,
      notes: "Sneaky",
    });
    expect(
      imported.creatures[0].fields.map(({ label, value }) => ({ label, value })),
    ).toEqual([
      { label: "AC", value: "15" },
      { label: "Speed", value: "30 ft" },
    ]);
  });

  it("keeps the header-only template safe to import before filling rows", () => {
    expect(() =>
      parseCreatureCsv(CREATURE_CSV_TEMPLATE_FILENAME, CREATURE_CSV_TEMPLATE),
    ).toThrow(/no creatures/i);
  });
});
