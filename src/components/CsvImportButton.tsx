import { useRef, type ChangeEvent } from "react";
import { Upload } from "lucide-react";
import { IconButton } from "./IconButton";

export type CsvFileInput = {
  filename: string;
  text: string;
};

export type CsvImportButtonProps = {
  label?: string;
  inputLabel: string;
  onFiles: (files: CsvFileInput[]) => void | Promise<void>;
  onError?: (message: string) => void;
};

function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () =>
      reject(reader.error ?? new Error(`Failed to read ${file.name}.`));
    reader.readAsText(file);
  });
}

export function CsvImportButton({
  label = "Import CSV",
  inputLabel,
  onFiles,
  onError,
}: CsvImportButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (selected.length === 0) return;

    try {
      const files = await Promise.all(
        selected.map(async (file) => ({
          filename: file.name,
          text: await readFileText(file),
        })),
      );
      await onFiles(files);
    } catch (error) {
      onError?.(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <>
      <IconButton
        label={label}
        icon={Upload}
        onClick={() => inputRef.current?.click()}
      />
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        multiple
        aria-label={inputLabel}
        style={{ display: "none" }}
        onChange={handleChange}
      />
    </>
  );
}
