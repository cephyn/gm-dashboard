import { nameFromCsvFilename, parseCsv, type CsvRecord } from "../../dashboard/csv";
import { createId } from "../../dashboard/document";
import type { RandomTableEntry } from "../../dashboard/types";

export type TableCsvImport = {
  name: string;
  entries: RandomTableEntry[];
};

const TEXT_HEADERS = new Set(["text", "entry", "result", "value"]);
const WEIGHT_HEADER = "weight";

type TableHeader = {
  textIndex: number;
  weightIndex?: number;
};

function normalizeHeader(cell: string): string {
  return cell.trim().toLowerCase();
}

function isBlankRow(record: CsvRecord): boolean {
  return record.cells.every((cell) => cell.trim() === "");
}

function parsePositiveWeight(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function isDataPair(record: CsvRecord): boolean {
  if (record.cells.length !== 2) return false;
  const first = normalizeHeader(record.cells[0]);
  return TEXT_HEADERS.has(first) && parsePositiveWeight(record.cells[1]) !== null;
}

function detectHeader(
  filename: string,
  record: CsvRecord,
): TableHeader | null {
  const headers = record.cells.map(normalizeHeader);
  const hasRecognized = headers.some(
    (header) => TEXT_HEADERS.has(header) || header === WEIGHT_HEADER,
  );
  if (!hasRecognized || isDataPair(record)) return null;

  const weightIndex = headers.findIndex((header) => header === WEIGHT_HEADER);
  let textIndex = headers.findIndex((header) => TEXT_HEADERS.has(header));
  if (textIndex === -1) {
    textIndex = headers.findIndex(
      (header) => header !== WEIGHT_HEADER && header !== "",
    );
  }
  if (textIndex === -1) {
    throw new Error(
      `${filename}: row ${record.row}: table CSV needs a text column.`,
    );
  }
  return {
    textIndex,
    ...(weightIndex === -1 ? {} : { weightIndex }),
  };
}

export function parseTableCsv(
  filename: string,
  text: string,
  nextId: () => string = createId,
): TableCsvImport {
  const name = nameFromCsvFilename(filename);
  const rows = parseCsv(text).filter((record) => !isBlankRow(record));
  if (rows.length === 0) {
    throw new Error(`${filename}: CSV has no entries.`);
  }

  const header = detectHeader(filename, rows[0]);
  const dataRows = header === null ? rows : rows.slice(1);
  const entries: RandomTableEntry[] = [];

  for (const record of dataRows) {
    let textValue = "";
    let weightValue = "";

    if (header === null) {
      if (record.cells.length > 2) {
        throw new Error(
          `${filename}: row ${record.row}: headerless table CSV supports at most 2 columns; add a header row.`,
        );
      }
      textValue = record.cells[0] ?? "";
      weightValue = record.cells[1] ?? "";
    } else {
      textValue = record.cells[header.textIndex] ?? "";
      weightValue =
        header.weightIndex === undefined
          ? ""
          : (record.cells[header.weightIndex] ?? "");
    }

    const entryText = textValue.trim();
    if (entryText === "") {
      throw new Error(
        `${filename}: row ${record.row}: entry text is required.`,
      );
    }

    let weight = 1;
    if (weightValue.trim() !== "") {
      const parsedWeight = parsePositiveWeight(weightValue);
      if (parsedWeight === null) {
        throw new Error(
          `${filename}: row ${record.row}: weight must be a positive number.`,
        );
      }
      weight = parsedWeight;
    }

    entries.push({ id: nextId(), text: entryText, weight });
  }

  if (entries.length === 0) {
    throw new Error(`${filename}: CSV has no entries.`);
  }

  return { name, entries };
}
