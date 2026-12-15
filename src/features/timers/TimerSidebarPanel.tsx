import { useId, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { IconButton } from "../../components/IconButton";
import { activeSession, createIncrementalTimer, createTimer } from "../../dashboard/document";
import { useDashboard } from "../../dashboard/DashboardContext";
import { durationFromParts, parseInitialValue } from "../../dashboard/timerMath";
import type { TimerGroup } from "../../dashboard/types";
import { TimerGroupField } from "./TimerGroupField";
import { resolveTimerGroup } from "./timerGroup";

export type TimerSidebarPanelProps = {
  onClose: () => void;
};

export function TimerSidebarPanel({ onClose }: TimerSidebarPanelProps) {
  const { document, dispatch } = useDashboard();
  const groups = activeSession(document).timerGroups;
  const id = useId();
  const [name, setName] = useState("");
  const [type, setType] = useState<"clock" | "incremental">("clock");
  const [initialValue, setInitialValue] = useState("0");
  const [groupChoice, setGroupChoice] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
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
    let timer;
    let newGroup: TimerGroup | undefined;
    if (type === "incremental") {
      const value = parseInitialValue(initialValue);
      if (value === null) {
        setError("Enter a non-negative whole number for the starting value.");
        return;
      }
      const resolved = resolveTimerGroup(groups, groupChoice, newGroupName);
      if (!resolved.ok) {
        setError(resolved.error);
        return;
      }
      newGroup = resolved.newGroup;
      timer = createIncrementalTimer(trimmedName, value, resolved.groupId);
    } else {
      const durationMs = durationFromParts(minutes, seconds);
      if (durationMs === null) {
        setError("Enter a valid duration greater than zero.");
        return;
      }
      timer = createTimer({ name: trimmedName, durationMs });
    }
    setError(null);
    if (newGroup !== undefined) {
      dispatch({ type: "ADD_TIMER_GROUP", group: newGroup });
    }
    dispatch({
      type: "ADD_TIMER",
      timer,
    });
    setName("");
    setMinutes("");
    setSeconds("");
    setInitialValue("0");
    setGroupChoice("");
    setNewGroupName("");
  };

  return (
    <div className="sidebar-panel">
      <header className="sidebar-panel__header">
        <h3>Timer</h3>
        <IconButton label="Close panel" icon={X} onClick={onClose} />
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
          <label htmlFor={`${id}-type`}>Timer type</label>
          <select
            id={`${id}-type`}
            value={type}
            onChange={(event) =>
              setType(event.target.value === "incremental" ? "incremental" : "clock")
            }
          >
            <option value="clock">Clock</option>
            <option value="incremental">Incremental</option>
          </select>
        </div>
        {type === "incremental" ? (
          <>
            <div className="form-field">
              <label htmlFor={`${id}-initial-value`}>Starting value</label>
              <input
                id={`${id}-initial-value`}
                value={initialValue}
                inputMode="numeric"
                onChange={(event) => setInitialValue(event.target.value)}
              />
            </div>
            <TimerGroupField
              idPrefix={id}
              groups={groups}
              value={groupChoice}
              onChange={setGroupChoice}
              newGroupName={newGroupName}
              onNewGroupNameChange={setNewGroupName}
            />
          </>
        ) : (
          <>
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
          </>
        )}
        <button type="submit">Add timer</button>
      </form>
    </div>
  );
}
