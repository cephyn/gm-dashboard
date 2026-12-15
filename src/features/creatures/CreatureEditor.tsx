import { useId, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { IconButton } from "../../components/IconButton";
import { Modal } from "../../components/Modal";
import { createCreature, createId } from "../../dashboard/document";
import { useDashboard } from "../../dashboard/DashboardContext";
import type { Creature, CreatureField } from "../../dashboard/types";

export type CreatureEditorProps = {
  creature?: Creature;
  onClose: () => void;
};

type FieldDraft = {
  id: string;
  label: string;
  value: string;
};

type CreatureValidation =
  | {
      name: string;
      library?: string;
      system?: string;
      tags: string[];
      maxHp?: number;
      fields: CreatureField[];
      notes: string;
    }
  | { error: string };

function parseTags(value: string): string[] {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag !== "");
}

function parseMaxHp(value: string): { value: number | undefined } | { error: string } {
  const trimmed = value.trim();
  if (trimmed === "") return { value: undefined };
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { error: "Max HP must be a non-negative number." };
  }
  return { value: parsed };
}

function validateCreature(
  name: string,
  library: string,
  system: string,
  tagsInput: string,
  maxHpInput: string,
  fieldDrafts: readonly FieldDraft[],
  notes: string,
): CreatureValidation {
  const trimmedName = name.trim();
  if (trimmedName === "") {
    return { error: "Creature name is required." };
  }
  const maxHpResult = parseMaxHp(maxHpInput);
  if ("error" in maxHpResult) {
    return { error: maxHpResult.error };
  }
  const fields: CreatureField[] = [];
  for (const draft of fieldDrafts) {
    const label = draft.label.trim();
    if (label === "") continue;
    fields.push({ id: draft.id, label, value: draft.value.trim() });
  }
  const trimmedSystem = system.trim();
  const trimmedLibrary = library.trim();
  return {
    name: trimmedName,
    ...(trimmedLibrary === "" ? {} : { library: trimmedLibrary }),
    system: trimmedSystem === "" ? undefined : trimmedSystem,
    tags: parseTags(tagsInput),
    maxHp: maxHpResult.value,
    fields,
    notes: notes.trim(),
  };
}

function initialFieldDrafts(creature?: Creature): FieldDraft[] {
  if (creature && creature.fields.length > 0) {
    return creature.fields.map((field) => ({
      id: field.id,
      label: field.label,
      value: field.value,
    }));
  }
  return [{ id: createId(), label: "", value: "" }];
}

export function CreatureEditor({ creature, onClose }: CreatureEditorProps) {
  const { document, dispatch } = useDashboard();
  const id = useId();
  const [name, setName] = useState(creature?.name ?? "");
  const [library, setLibrary] = useState(creature?.library ?? "");
  const [system, setSystem] = useState(creature?.system ?? "");
  const libraryNames = Array.from(
    new Set(
      document.library.creatures
        .map((existing) => existing.library?.trim() ?? "")
        .filter((name) => name !== ""),
    ),
  );
  const [tagsInput, setTagsInput] = useState(creature?.tags.join(", ") ?? "");
  const [maxHp, setMaxHp] = useState(
    creature?.maxHp !== undefined ? String(creature.maxHp) : "",
  );
  const [fields, setFields] = useState<FieldDraft[]>(() =>
    initialFieldDrafts(creature),
  );
  const [notes, setNotes] = useState(creature?.notes ?? "");
  const [error, setError] = useState<string | null>(null);

  const updateField = (index: number, update: Partial<Pick<FieldDraft, "label" | "value">>) => {
    setFields((current) =>
      current.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, ...update } : field,
      ),
    );
  };

  const addField = () => {
    setFields((current) => [...current, { id: createId(), label: "", value: "" }]);
  };

  const removeField = (index: number) => {
    setFields((current) => current.filter((_, fieldIndex) => fieldIndex !== index));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateCreature(
      name,
      library,
      system,
      tagsInput,
      maxHp,
      fields,
      notes,
    );
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    if (creature) {
      dispatch({
        type: "UPDATE_CREATURE",
        creature: {
          ...creature,
          name: result.name,
          library: result.library,
          system: result.system,
          tags: result.tags,
          maxHp: result.maxHp,
          fields: result.fields,
          notes: result.notes,
        },
      });
    } else {
      dispatch({
        type: "ADD_CREATURE",
        creature: createCreature({
          name: result.name,
          library: result.library,
          system: result.system,
          tags: result.tags,
          maxHp: result.maxHp,
          fields: result.fields,
          notes: result.notes,
        }),
      });
    }
    onClose();
  };

  return (
    <Modal title={creature ? "Edit creature" : "New creature"} onClose={onClose}>
      <form className="creature-editor" onSubmit={handleSubmit} noValidate>
        {error !== null && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-field">
          <label htmlFor={`${id}-name`}>Creature name</label>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-library`}>Creature library</label>
          <input
            id={`${id}-library`}
            list={`${id}-libraries`}
            value={library}
            onChange={(event) => setLibrary(event.target.value)}
          />
          <datalist id={`${id}-libraries`}>
            {libraryNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-system`}>Game system</label>
          <input
            id={`${id}-system`}
            value={system}
            onChange={(event) => setSystem(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-tags`}>Creature tags, comma separated</label>
          <input
            id={`${id}-tags`}
            value={tagsInput}
            onChange={(event) => setTagsInput(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-max-hp`}>Max HP</label>
          <input
            id={`${id}-max-hp`}
            value={maxHp}
            inputMode="decimal"
            onChange={(event) => setMaxHp(event.target.value)}
          />
        </div>
        <div className="creature-editor__fields">
          {fields.map((field, index) => (
            <div key={field.id} className="creature-editor__field">
              <div className="form-field">
                <label htmlFor={`${id}-field-${index}-label`}>Field label</label>
                <input
                  id={`${id}-field-${index}-label`}
                  value={field.label}
                  onChange={(event) =>
                    updateField(index, { label: event.target.value })
                  }
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${id}-field-${index}-value`}>Field value</label>
                <input
                  id={`${id}-field-${index}-value`}
                  value={field.value}
                  onChange={(event) =>
                    updateField(index, { value: event.target.value })
                  }
                />
              </div>
              <IconButton
                label="Remove field"
                icon={Trash2}
                tone="danger"
                onClick={() => removeField(index)}
              />
            </div>
          ))}
        </div>
        <IconButton label="Add field" icon={Plus} onClick={addField} />
        <div className="form-field">
          <label htmlFor={`${id}-notes`}>Notes</label>
          <textarea
            id={`${id}-notes`}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
        <button type="submit">Save</button>
      </form>
    </Modal>
  );
}
