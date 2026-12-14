import { useId, useState, type FormEvent } from "react";
import { Modal } from "../../components/Modal";
import { createTracker } from "../../dashboard/document";
import { useDashboard } from "../../dashboard/DashboardContext";
import type { HealthTracker } from "../../dashboard/types";

export type TrackerEditorProps = {
  tracker?: HealthTracker;
  onClose: () => void;
};

type TrackerValidation =
  | {
      name: string;
      poolLabel: string;
      current: number;
      max: number;
      step: number;
      note: string;
    }
  | { error: string };

function parseFinite(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function validateTracker(
  name: string,
  poolLabel: string,
  currentInput: string,
  maxInput: string,
  stepInput: string,
  note: string,
): TrackerValidation {
  const trimmedName = name.trim();
  if (trimmedName === "") {
    return { error: "Tracker name is required." };
  }
  const max = parseFinite(maxInput);
  if (max === null || max < 0) {
    return { error: "Enter a valid max value of 0 or greater." };
  }
  const step = parseFinite(stepInput);
  if (step === null || step <= 0) {
    return { error: "Enter a valid step greater than zero." };
  }
  const current = parseFinite(currentInput);
  if (current === null) {
    return { error: "Enter a valid current value." };
  }
  const trimmedPoolLabel = poolLabel.trim();
  return {
    name: trimmedName,
    poolLabel: trimmedPoolLabel === "" ? "HP" : trimmedPoolLabel,
    current,
    max,
    step,
    note,
  };
}

export function TrackerEditor({ tracker, onClose }: TrackerEditorProps) {
  const { dispatch } = useDashboard();
  const id = useId();
  const [name, setName] = useState(tracker?.name ?? "");
  const [poolLabel, setPoolLabel] = useState(tracker?.poolLabel ?? "HP");
  const [current, setCurrent] = useState(
    tracker ? String(tracker.current) : "",
  );
  const [max, setMax] = useState(tracker ? String(tracker.max) : "");
  const [step, setStep] = useState(tracker ? String(tracker.step) : "1");
  const [note, setNote] = useState(tracker?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateTracker(name, poolLabel, current, max, step, note);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    if (tracker) {
      dispatch({
        type: "UPDATE_TRACKER",
        tracker: {
          ...tracker,
          name: result.name,
          poolLabel: result.poolLabel,
          current: result.current,
          max: result.max,
          step: result.step,
          note: result.note,
        },
      });
    } else {
      dispatch({
        type: "ADD_TRACKER",
        tracker: createTracker({
          name: result.name,
          poolLabel: result.poolLabel,
          current: result.current,
          max: result.max,
          step: result.step,
          note: result.note,
        }),
      });
    }
    onClose();
  };

  return (
    <Modal title={tracker ? "Edit tracker" : "Add tracker"} onClose={onClose}>
      <form className="tracker-editor" onSubmit={handleSubmit} noValidate>
        {error !== null && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-field">
          <label htmlFor={`${id}-name`}>Name</label>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-pool`}>Pool label</label>
          <input
            id={`${id}-pool`}
            value={poolLabel}
            onChange={(event) => setPoolLabel(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-current`}>Current</label>
          <input
            id={`${id}-current`}
            value={current}
            inputMode="numeric"
            onChange={(event) => setCurrent(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-max`}>Max</label>
          <input
            id={`${id}-max`}
            value={max}
            inputMode="numeric"
            onChange={(event) => setMax(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-step`}>Step</label>
          <input
            id={`${id}-step`}
            value={step}
            inputMode="numeric"
            onChange={(event) => setStep(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-note`}>Note</label>
          <input
            id={`${id}-note`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        <button type="submit">Save</button>
      </form>
    </Modal>
  );
}
