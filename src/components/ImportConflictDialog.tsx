import { Modal } from "./Modal";

export type ImportConflictChoice = "replace" | "append";

export type ImportConflictDialogProps = {
  names: string[];
  choices: Record<string, ImportConflictChoice>;
  onChoiceChange: (name: string, choice: ImportConflictChoice) => void;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ImportConflictDialog({
  names,
  choices,
  onChoiceChange,
  onConfirm,
  onCancel,
}: ImportConflictDialogProps) {
  return (
    <Modal title="Name already exists" onClose={onCancel}>
      <div className="import-conflict">
        <p>These names already exist. Choose Replace or Append for each.</p>
        <ul className="import-conflict__list">
          {names.map((name) => (
            <li key={name} className="import-conflict__item">
              <span>{name}</span>
              <select
                aria-label={`${name} action`}
                value={choices[name] ?? "replace"}
                onChange={(event) =>
                  onChoiceChange(
                    name,
                    event.target.value as ImportConflictChoice,
                  )
                }
              >
                <option value="replace">Replace</option>
                <option value="append">Append</option>
              </select>
            </li>
          ))}
        </ul>
        <div className="confirm-dialog__actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" onClick={onConfirm}>
            Import
          </button>
        </div>
      </div>
    </Modal>
  );
}
