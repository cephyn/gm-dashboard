import { useId, useState, type FormEvent } from "react";
import { Modal } from "../../components/Modal";
import { createTimer } from "../../dashboard/document";
import { useDashboard } from "../../dashboard/DashboardContext";
import { durationFromParts } from "../../dashboard/timerMath";
import type { Timer } from "../../dashboard/types";

export type TimerEditorProps = {
  timer?: Timer;
  onClose: () => void;
};

type TimerValidation = { name: string; durationMs: number } | { error: string };

function validateTimer(name: string, minutes: string, seconds: string): TimerValidation {
  const trimmedName = name.trim();
  if (trimmedName === "") {
    return { error: "Timer name is required." };
  }
  const durationMs = durationFromParts(minutes, seconds);
  if (durationMs === null) {
    return { error: "Enter a valid duration greater than zero." };
  }
  return { name: trimmedName, durationMs };
}

function splitDuration(durationMs: number): { minutes: string; seconds: string } {
  const totalSeconds = Math.round(durationMs / 1000);
  return {
    minutes: String(Math.floor(totalSeconds / 60)),
    seconds: String(totalSeconds % 60),
  };
}

export function TimerEditor({ timer, onClose }: TimerEditorProps) {
  const { dispatch } = useDashboard();
  const id = useId();
  const [name, setName] = useState(timer?.name ?? "");
  const [minutes, setMinutes] = useState(() =>
    timer ? splitDuration(timer.durationMs).minutes : "",
  );
  const [seconds, setSeconds] = useState(() =>
    timer ? splitDuration(timer.durationMs).seconds : "",
  );
  const [muted, setMuted] = useState(timer?.muted ?? false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateTimer(name, minutes, seconds);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    if (timer) {
      dispatch({
        type: "UPDATE_TIMER",
        timer: {
          ...timer,
          name: result.name,
          durationMs: result.durationMs,
          muted,
        },
      });
    } else {
      dispatch({
        type: "ADD_TIMER",
        timer: createTimer({
          name: result.name,
          durationMs: result.durationMs,
          muted,
        }),
      });
    }
    onClose();
  };

  return (
    <Modal title={timer ? "Edit timer" : "Add timer"} onClose={onClose}>
      <form className="timer-editor" onSubmit={handleSubmit} noValidate>
        {error !== null && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-field">
          <label htmlFor={`${id}-name`}>Timer name</label>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-minutes`}>Minutes</label>
          <input
            id={`${id}-minutes`}
            value={minutes}
            inputMode="numeric"
            onChange={(event) => setMinutes(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-seconds`}>Seconds</label>
          <input
            id={`${id}-seconds`}
            value={seconds}
            inputMode="numeric"
            onChange={(event) => setSeconds(event.target.value)}
          />
        </div>
        <div className="form-field form-field--checkbox">
          <input
            id={`${id}-muted`}
            type="checkbox"
            checked={muted}
            onChange={(event) => setMuted(event.target.checked)}
          />
          <label htmlFor={`${id}-muted`}>Muted</label>
        </div>
        <button type="submit">Save</button>
      </form>
    </Modal>
  );
}
