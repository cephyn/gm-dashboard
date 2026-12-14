import { nameFromCsvFilename, parseCsv, type CsvRecord } from "../../dashboard/csv";
import { createId } from "../../dashboard/document";
import type { Creature, CreatureField } from "../../dashboard/types";

export type CreatureCsvImport = {
  library: string;
  creatures: Creature[];
};

type ReservedField = "name" | "system" | "tags" | "maxHp" | "notes";

const RESERVED_ALIASES: Record<string, ReservedField> = {
  name: "name",
  creature: "name",
  creaturename: "name",
  system: "system",
  gamesystem: "system",
  tags: "tags",
  tag: "tags",
  maxhp: "maxHp",
  hp: "maxHp",
  hitpoints: "maxHp",
  notes: "notes",
  note: "notes",
};

type CreatureColumns = {
  reserved: Partial<Record<ReservedField, number>>;
  fields: Array<{ label: string; index: number }>;
};

function normalizeHeader(cell: string): string {
  return cell.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function isBlankRow(record: CsvRecord): boolean {
  return record.cells.every((cell) => cell.trim() === "");
}

function parseTags(value: string): string[] {
  return value
    .split(/[,;]/)
    .map((tag) => tag.trim())
    .filter((tag) => tag !== "");
}

function mapColumns(
  filename: string,
  header: CsvRecord,
  dataRows: CsvRecord[],
): CreatureColumns {
  const reserved: Partial<Record<ReservedField, number>> = {};
  const fields: Array<{ label: string; index: number }> = [];
  const emptyHeaderColumns: number[] = [];

  header.cells.forEach((cell, index) => {
    const label = cell.trim();
    if (label === "") {
      emptyHeaderColumns.push(index);
      return;
    }
    const reservedField = RESERVED_ALIASES[normalizeHeader(label)];
    if (reservedField === undefined) {
      fields.push({ label, index });
      return;
    }
    if (reserved[reservedField] !== undefined) {
      throw new Error(
        `${filename}: row ${header.row}: duplicate reserved column "${label}".`,
      );
    }
    reserved[reservedField] = index;
  });

  if (reserved.name === undefined) {
    throw new Error(`${filename}: creature CSV needs a name column.`);
  }

  for (const columnIndex of emptyHeaderColumns) {
    const recordWithValue = dataRows.find(
      (record) => (record.cells[columnIndex] ?? "").trim() !== "",
    );
    if (recordWithValue !== undefined) {
      throw new Error(
        `${filename}: row ${recordWithValue.row}: column ${columnIndex + 1} has a value but no header.`,
      );
    }
  }

  for (const record of dataRows) {
    for (
      let columnIndex = header.cells.length;
      columnIndex < record.cells.length;
      columnIndex += 1
    ) {
      if ((record.cells[columnIndex] ?? "").trim() !== "") {
        throw new Error(
          `${filename}: row ${record.row}: column ${columnIndex + 1} has a value but no header.`,
        );
      }
    }
  }

  return { reserved, fields };
}

export function parseCreatureCsv(
  filename: string,
  text: string,
  nextId: () => string = createId,
): CreatureCsvImport {
  const library = nameFromCsvFilename(filename);
  const rows = parseCsv(text).filter((record) => !isBlankRow(record));
  if (rows.length === 0) {
    throw new Error(`${filename}: CSV has no creatures.`);
  }

  const [header, ...dataRows] = rows;
  if (dataRows.length === 0) {
    throw new Error(`${filename}: CSV has no creatures.`);
  }

  const columns = mapColumns(filename, header, dataRows);
  const creatures: Creature[] = [];

  for (const record of dataRows) {
    const cellAt = (index: number | undefined) =>
      index === undefined ? "" : (record.cells[index] ?? "");

    const name = cellAt(columns.reserved.name).trim();
    if (name === "") {
      throw new Error(
        `${filename}: row ${record.row}: creature name is required.`,
      );
    }

    const systemValue = cellAt(columns.reserved.system).trim();
    const maxHpValue = cellAt(columns.reserved.maxHp).trim();
    let maxHp: number | undefined;
    if (maxHpValue !== "") {
      const parsedMaxHp = Number(maxHpValue);
      if (!Number.isFinite(parsedMaxHp) || parsedMaxHp < 0) {
        throw new Error(
          `${filename}: row ${record.row}: max HP must be a non-negative number.`,
        );
      }
      maxHp = parsedMaxHp;
    }

    const creatureId = nextId();
    const fields: CreatureField[] = [];
    for (const field of columns.fields) {
      const value = (record.cells[field.index] ?? "").trim();
      if (value === "") continue;
      fields.push({ id: nextId(), label: field.label, value });
    }

    const creature: Creature = {
      id: creatureId,
      name,
      library,
      tags: parseTags(cellAt(columns.reserved.tags)),
      fields,
      notes: cellAt(columns.reserved.notes).trim(),
    };
    if (systemValue !== "") {
      creature.system = systemValue;
    }
    if (maxHp !== undefined) {
      creature.maxHp = maxHp;
    }
    creatures.push(creature);
  }

  return { library, creatures };
}
