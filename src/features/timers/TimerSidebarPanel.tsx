import { useId, useState, type FormEvent } from "react";
import { createTimer } from "../../dashboard/document";
import { useDashboard } from "../../dashboard/DashboardContext";
import { durationFromParts } from "../../dashboard/timerMath";

export type TimerSidebarPanelProps = {
  onClose: () => void;
};

export function TimerSidebarPanel({ onClose }: TimerSidebarPanelProps) {
  const { dispatch } = useDashboard();
  const id = useId();
  const [name, setName] = useState("");
  const [minutes, setMinutes] = useState("");
  const [seconds, setSeconds] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName === "") {
      setError("Timer name is required.");
      return;
    }
    const durationMs = durationFromParts(minutes, seconds);
    if (durationMs === null) {
      setError("Enter a valid duration greater than zero.");
      return;
    }
    setError(null);
    dispatch({
      type: "ADD_TIMER",
      timer: createTimer({ name: trimmedName, durationMs }),
    });
    setName("");
    setMinutes("");
    setSeconds("");
  };

  return (
    <div className="sidebar-panel">
      <header className="sidebar-panel__header">
        <h3>Timer</h3>
        <button type="button" onClick={onClose}>
          Close panel
        </button>
      </header>
      <form className="timer-form" onSubmit={handleSubmit} noValidate>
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
        <button type="submit">Add timer</button>
      </form>
    </div>
  );
}
