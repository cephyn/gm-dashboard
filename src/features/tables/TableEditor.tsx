import { useId, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { IconButton } from "../../components/IconButton";
import { Modal } from "../../components/Modal";
import { createId, createRandomTable } from "../../dashboard/document";
import { useDashboard } from "../../dashboard/DashboardContext";
import type { RandomTable, RandomTableEntry } from "../../dashboard/types";

export type TableEditorProps = {
  table?: RandomTable;
  onClose: () => void;
};

type EntryDraft = {
  id: string;
  text: string;
  weight: string;
};

type TableValidation =
  | {
      name: string;
      description: string;
      tags: string[];
      entries: RandomTableEntry[];
    }
  | { error: string };

function parseWeight(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseTags(value: string): string[] {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag !== "");
}

function validateTable(
  name: string,
  description: string,
  tagsInput: string,
  entryDrafts: readonly EntryDraft[],
): TableValidation {
  const trimmedName = name.trim();
  if (trimmedName === "") {
    return { error: "Table name is required." };
  }
  if (entryDrafts.length === 0) {
    return { error: "Add at least one entry." };
  }
  const entries: RandomTableEntry[] = [];
  for (const draft of entryDrafts) {
    const trimmedText = draft.text.trim();
    if (trimmedText === "") {
      return { error: "Entry text is required." };
    }
    const weight = parseWeight(draft.weight);
    if (weight === null) {
      return { error: "Entry weight must be a positive number." };
    }
    entries.push({ id: draft.id, text: trimmedText, weight });
  }
  return {
    name: trimmedName,
    description: description.trim(),
    tags: parseTags(tagsInput),
    entries,
  };
}

function initialEntryDrafts(table?: RandomTable): EntryDraft[] {
  if (table && table.entries.length > 0) {
    return table.entries.map((entry) => ({
      id: entry.id,
      text: entry.text,
      weight: String(entry.weight),
    }));
  }
  return [{ id: createId(), text: "", weight: "1" }];
}

export function TableEditor({ table, onClose }: TableEditorProps) {
  const { dispatch } = useDashboard();
  const id = useId();
  const [name, setName] = useState(table?.name ?? "");
  const [description, setDescription] = useState(table?.description ?? "");
  const [tagsInput, setTagsInput] = useState(table?.tags.join(", ") ?? "");
  const [entries, setEntries] = useState<EntryDraft[]>(() =>
    initialEntryDrafts(table),
  );
  const [error, setError] = useState<string | null>(null);

  const updateEntry = (
    index: number,
    update: Partial<Pick<EntryDraft, "text" | "weight">>,
  ) => {
    setEntries((current) =>
      current.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, ...update } : entry,
      ),
    );
  };

  const removeEntry = (index: number) => {
    setEntries((current) =>
      current.filter((_, entryIndex) => entryIndex !== index),
    );
  };

  const addEntry = () => {
    setEntries((current) => [
      ...current,
      { id: createId(), text: "", weight: "1" },
    ]);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateTable(name, description, tagsInput, entries);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    if (table) {
      dispatch({
        type: "UPDATE_TABLE",
        table: {
          ...table,
          name: result.name,
          description: result.description,
          tags: result.tags,
          entries: result.entries,
        },
      });
    } else {
      dispatch({
        type: "ADD_TABLE",
        table: createRandomTable({
          name: result.name,
          description: result.description,
          tags: result.tags,
          entries: result.entries,
        }),
      });
    }
    onClose();
  };

  return (
    <Modal title={table ? "Edit table" : "New table"} onClose={onClose}>
      <form className="table-editor" onSubmit={handleSubmit} noValidate>
        {error !== null && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-field">
          <label htmlFor={`${id}-name`}>Table name</label>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-description`}>Table description</label>
          <input
            id={`${id}-description`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-tags`}>Tags, comma separated</label>
          <input
            id={`${id}-tags`}
            value={tagsInput}
            onChange={(event) => setTagsInput(event.target.value)}
          />
        </div>
        <div className="table-editor__entries">
          {entries.map((entry, index) => (
            <div key={entry.id} className="table-editor__entry">
              <div className="form-field">
                <label htmlFor={`${id}-entry-${index}-text`}>Entry text</label>
                <input
                  id={`${id}-entry-${index}-text`}
                  value={entry.text}
                  onChange={(event) =>
                    updateEntry(index, { text: event.target.value })
                  }
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${id}-entry-${index}-weight`}>
                  Entry weight
                </label>
                <input
                  id={`${id}-entry-${index}-weight`}
                  value={entry.weight}
                  inputMode="decimal"
                  onChange={(event) =>
                    updateEntry(index, { weight: event.target.value })
                  }
                />
              </div>
              <IconButton
                label="Remove entry"
                icon={Trash2}
                tone="danger"
                onClick={() => removeEntry(index)}
              />
            </div>
          ))}
        </div>
        <IconButton label="Add entry" icon={Plus} onClick={addEntry} />
        <button type="submit">Save</button>
      </form>
    </Modal>
  );
}
