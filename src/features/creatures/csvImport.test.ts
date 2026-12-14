import { describe, expect, it } from "vitest";
import { parseCreatureCsv } from "./csvImport";

function sequentialIds(prefix = "c") {
  let count = 0;
  return () => `${prefix}${++count}`;
}

describe("parseCreatureCsv", () => {
  it("maps reserved columns, tags, max HP, notes, and extra fields", () => {
    expect(
      parseCreatureCsv(
        "Monsters.csv",
        'name,system,tags,maxHp,notes,AC,Speed\nGoblin,Generic,"goblinoid, forest",9,Sneaky,15,30 ft',
        sequentialIds(),
      ),
    ).toEqual({
      library: "Monsters",
      creatures: [
        {
          id: "c1",
          name: "Goblin",
          library: "Monsters",
          system: "Generic",
          tags: ["goblinoid", "forest"],
          maxHp: 9,
          notes: "Sneaky",
          fields: [
            { id: "c2", label: "AC", value: "15" },
            { id: "c3", label: "Speed", value: "30 ft" },
          ],
        },
      ],
    });
  });

  it("maps header aliases, splits semicolon tags, and omits blank extra fields", () => {
    const result = parseCreatureCsv(
      "Beasts.csv",
      "Name,Game System,Tags,HP,Notes,Armor_Class,Speed\nOgre,Generic,giant; brute,,Slow,11,",
      sequentialIds(),
    );

    expect(result.library).toBe("Beasts");
    const [ogre] = result.creatures;
    expect(ogre).toMatchObject({
      id: "c1",
      name: "Ogre",
      library: "Beasts",
      system: "Generic",
      tags: ["giant", "brute"],
      notes: "Slow",
    });
    expect(ogre.maxHp).toBeUndefined();
    expect(ogre.fields).toEqual([
      { id: "c2", label: "Armor_Class", value: "11" },
    ]);
  });

  it("skips blank rows and ignores empty trailing header columns", () => {
    const result = parseCreatureCsv(
      "Beasts.csv",
      "name,\n\nWolf,\nCat,",
      sequentialIds(),
    );

    expect(result.creatures.map((creature) => creature.name)).toEqual([
      "Wolf",
      "Cat",
    ]);
    expect(result.creatures[0].fields).toEqual([]);
  });

  it("rejects missing name, invalid max HP, duplicate headers, and blank names", () => {
    expect(() =>
      parseCreatureCsv("Bad.csv", "title,system\nGoblin,Generic"),
    ).toThrow(/name column/i);
    expect(() =>
      parseCreatureCsv("Bad.csv", "name,maxHp\nGoblin,-1"),
    ).toThrow(/Bad\.csv.*row 2.*max/i);
    expect(() =>
      parseCreatureCsv("Bad.csv", "name,maxHp\nGoblin,many"),
    ).toThrow(/Bad\.csv.*row 2.*max/i);
    expect(() =>
      parseCreatureCsv("Bad.csv", "name,hp,max hp\nGoblin,9,10"),
    ).toThrow(/duplicate/i);
    expect(() =>
      parseCreatureCsv("Bad.csv", "name,system\n,Generic"),
    ).toThrow(/Bad\.csv.*row 2.*name/i);
  });

  it("rejects a header-less value and a file with no creature rows", () => {
    expect(() =>
      parseCreatureCsv("Bad.csv", "name,\nGoblin,15"),
    ).toThrow(/header/i);
    expect(() => parseCreatureCsv("Bad.csv", "name,system")).toThrow(
      /no creatures/i,
    );
    expect(() => parseCreatureCsv("Bad.csv", "")).toThrow(/no creatures/i);
  });

  it("rejects extra values beyond the header but allows empty trailing cells", () => {
    expect(() =>
      parseCreatureCsv("Bad.csv", "name\nGoblin,15"),
    ).toThrow(/Bad\.csv.*row 2.*column 2.*header/i);
    expect(() =>
      parseCreatureCsv("Bad.csv", "name,system\nGoblin,Generic,15"),
    ).toThrow(/Bad\.csv.*row 2.*column 3.*header/i);
    expect(
      parseCreatureCsv("Beasts.csv", "name\nWolf,", sequentialIds())
        .creatures[0].name,
    ).toBe("Wolf");
  });
});
