import { useId, useState, type FormEvent } from "react";
import { Modal } from "../../components/Modal";
import { activeSession, createIncrementalTimer, createTimer } from "../../dashboard/document";
import { useDashboard } from "../../dashboard/DashboardContext";
import { durationFromParts, parseInitialValue } from "../../dashboard/timerMath";
import type { Timer } from "../../dashboard/types";
import { TimerGroupField } from "./TimerGroupField";
import { resolveTimerGroup } from "./timerGroup";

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
  const { document, dispatch } = useDashboard();
  const groups = activeSession(document).timerGroups;
  const id = useId();
  const [name, setName] = useState(timer?.name ?? "");
  const [type, setType] = useState<"clock" | "incremental">(
    timer?.type === "incremental" ? "incremental" : "clock",
  );
  const [initialValue, setInitialValue] = useState(
    timer?.type === "incremental" ? String(timer.initialValue) : "0",
  );
  const [groupChoice, setGroupChoice] = useState(() =>
    timer?.type === "incremental" &&
    timer.groupId !== undefined &&
    groups.some((group) => group.id === timer.groupId)
      ? timer.groupId
      : "",
  );
  const [newGroupName, setNewGroupName] = useState("");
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
    if (type === "incremental") {
      const trimmedName = name.trim();
      const value = parseInitialValue(initialValue);
      if (trimmedName === "") {
        setError("Timer name is required.");
        return;
      }
      if (value === null) {
        setError("Enter a non-negative whole number for the starting value.");
        return;
      }
      const resolved = resolveTimerGroup(groups, groupChoice, newGroupName);
      if (!resolved.ok) {
        setError(resolved.error);
        return;
      }
      if (resolved.newGroup !== undefined) {
        dispatch({ type: "ADD_TIMER_GROUP", group: resolved.newGroup });
      }
      const next =
        timer?.type === "incremental"
          ? {
              ...timer,
              name: trimmedName,
              initialValue: value,
              groupId: resolved.groupId,
            }
          : createIncrementalTimer(trimmedName, value, resolved.groupId);
      dispatch(
        timer ? { type: "UPDATE_TIMER", timer: next } : { type: "ADD_TIMER", timer: next },
      );
      onClose();
      return;
    }
    const result = validateTimer(name, minutes, seconds);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    if (timer && timer.type !== "incremental") {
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
          <label htmlFor={`${id}-type`}>Timer type</label>
          <select
            id={`${id}-type`}
            value={type}
            disabled={timer !== undefined}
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
            <div className="form-field form-field--checkbox">
              <input
                id={`${id}-muted`}
                type="checkbox"
                checked={muted}
                onChange={(event) => setMuted(event.target.checked)}
              />
              <label htmlFor={`${id}-muted`}>Muted</label>
            </div>
          </>
        )}
        <button type="submit">Save</button>
      </form>
    </Modal>
  );
}
