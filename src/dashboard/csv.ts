export type CsvRecord = {
  row: number;
  cells: string[];
};

export function parseCsv(text: string): CsvRecord[] {
  const input = text.startsWith("\uFEFF") ? text.slice(1) : text;
  const records: CsvRecord[] = [];
  let row = 1;
  let cells: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldQuoted = false;
  let atFieldStart = true;
  let i = 0;

  const finishRecord = () => {
    cells.push(field);
    records.push({ row, cells });
    row += 1;
    cells = [];
    field = "";
    fieldQuoted = false;
    atFieldStart = true;
  };

  while (i < input.length) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 2;
        } else {
          inQuotes = false;
          i += 1;
        }
      } else {
        field += char;
        i += 1;
      }
      continue;
    }

    if (char === '"' && atFieldStart) {
      inQuotes = true;
      fieldQuoted = true;
      atFieldStart = false;
      i += 1;
    } else if (char === ",") {
      cells.push(field);
      field = "";
      atFieldStart = true;
      i += 1;
    } else if (char === "\r" || char === "\n") {
      const isCrLf = char === "\r" && input[i + 1] === "\n";
      finishRecord();
      i += isCrLf ? 2 : 1;
    } else {
      field += char;
      atFieldStart = false;
      i += 1;
    }
  }

  if (inQuotes) {
    throw new Error("Unclosed quoted field.");
  }
  if (cells.length > 0 || field.length > 0 || fieldQuoted) {
    finishRecord();
  }

  return records;
}

export function nameFromCsvFilename(filename: string): string {
  const trimmed = filename.trim();
  if (!trimmed.toLowerCase().endsWith(".csv")) {
    throw new Error("Only .csv files can be imported.");
  }
  const name = trimmed.slice(0, -4).trim();
  if (name === "") {
    throw new Error("CSV filename must provide a name.");
  }
  return name;
}
