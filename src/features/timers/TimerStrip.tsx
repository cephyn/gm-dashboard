import { useEffect, useRef, useState } from "react";
import { useDashboard } from "../../dashboard/DashboardContext";
import { activeSession } from "../../dashboard/document";
import {
  ADJUST_STEP_MS,
  formatDuration,
  timerRemainingMs,
} from "../../dashboard/timerMath";
import type { IncrementalTimer, Timer, TimerStatus } from "../../dashboard/types";
import { playChime } from "./chime";
import { TimerEditor } from "./TimerEditor";

export function TimerStrip() {
  const { document, dispatch, now } = useDashboard();
  const timers = activeSession(document).timers;
  const timerGroups = activeSession(document).timerGroups;
  const [editor, setEditor] = useState<{ timer?: Timer } | null>(null);
  const workspaceId = document.activeWorkspaceId;
  const previousStatusesRef = useRef<{
    workspaceId: string;
    statuses: Map<string, TimerStatus>;
  } | null>(null);
  const suppressedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const statuses = new Map(timers.map((timer) => [timer.id, timer.status]));
    const previous = previousStatusesRef.current;

    if (previous === null) {
      previousStatusesRef.current = { workspaceId, statuses };
      return;
    }

    if (previous.workspaceId !== workspaceId) {
      const switchedAt = Date.now();
      suppressedIdsRef.current = new Set();
      for (const timer of timers) {
        if (
          timer.status === "running" &&
          timer.endsAt !== undefined &&
          timer.endsAt <= switchedAt
        ) {
          suppressedIdsRef.current.add(timer.id);
        }
      }
      previousStatusesRef.current = { workspaceId, statuses };
      return;
    }

    const candidates = timers.filter(
      (timer) =>
        previous.statuses.get(timer.id) === "running" &&
        timer.status === "finished" &&
        !timer.muted,
    );
    const shouldChime = candidates.some(
      (timer) => !suppressedIdsRef.current.has(timer.id),
    );
    const runningIds = new Set(
      timers
        .filter((timer) => timer.status === "running")
        .map((timer) => timer.id),
    );
    for (const suppressedId of suppressedIdsRef.current) {
      if (!runningIds.has(suppressedId)) {
        suppressedIdsRef.current.delete(suppressedId);
      }
    }
    if (shouldChime) {
      playChime();
    }

    previousStatusesRef.current = { workspaceId, statuses };
  }, [timers, workspaceId]);

  const handleStartPause = (timer: Timer) => {
    if (timer.status === "running") {
      dispatch({ type: "PAUSE_TIMER", id: timer.id, now: Date.now() });
    } else if (timer.status === "idle" || timer.status === "paused") {
      dispatch({ type: "START_TIMER", id: timer.id, now: Date.now() });
    }
  };

  const renderTimer = (timer: Timer) => {
    const displayMs =
      timer.status === "running"
        ? timerRemainingMs(timer, now)
        : timer.remainingMs;
    const canAdjust = timer.status === "idle" || timer.status === "paused";
    const isFinished = timer.status === "finished";
    const isRunning = timer.status === "running";
    return (
      <article key={timer.id} id={`item-${timer.id}`} className="timer-item">
        <div className="timer-item__info">
          <h3 className="timer-name">{timer.name}</h3>
          <span className="timer-display">
            {timer.type === "incremental" ? timer.value : formatDuration(displayMs)}
          </span>
          {isFinished && (
            <span className="timer-badge timer-badge--done">Done</span>
          )}
          {timer.type !== "incremental" && timer.muted && (
            <span className="timer-badge">Muted</span>
          )}
        </div>
        <div className="timer-item__controls">
          {timer.type !== "incremental" && (
            <button
              type="button"
              disabled={isFinished}
              onClick={() => handleStartPause(timer)}
            >
              {isRunning ? "Pause" : "Start"}
            </button>
          )}
          <button
            type="button"
            onClick={() => dispatch({ type: "RESET_TIMER", id: timer.id })}
          >
            Reset
          </button>
          {timer.type === "incremental" ? (
            <>
              <button
                type="button"
                aria-label="Decrease"
                disabled={timer.value === 0}
                onClick={() =>
                  dispatch({ type: "ADJUST_INCREMENTAL_TIMER", id: timer.id, delta: -1 })
                }
              >
                ↓
              </button>
              <button
                type="button"
                aria-label="Increase"
                disabled={timer.value === Number.MAX_SAFE_INTEGER}
                onClick={() =>
                  dispatch({ type: "ADJUST_INCREMENTAL_TIMER", id: timer.id, delta: 1 })
                }
              >
                ↑
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={!canAdjust}
                onClick={() =>
                  dispatch({
                    type: "ADJUST_TIMER",
                    id: timer.id,
                    deltaMs: -ADJUST_STEP_MS,
                  })
                }
              >
                -10s
              </button>
              <button
                type="button"
                disabled={!canAdjust}
                onClick={() =>
                  dispatch({
                    type: "ADJUST_TIMER",
                    id: timer.id,
                    deltaMs: ADJUST_STEP_MS,
                  })
                }
              >
                +10s
              </button>
            </>
          )}
          <button type="button" onClick={() => setEditor({ timer })}>
            Edit
          </button>
          {timer.type !== "incremental" && (
            <button
              type="button"
              onClick={() =>
                dispatch({ type: "TOGGLE_TIMER_MUTED", id: timer.id })
              }
            >
              {timer.muted ? "Unmute" : "Mute"}
            </button>
          )}
          <button
            type="button"
            onClick={() => dispatch({ type: "REMOVE_TIMER", id: timer.id })}
          >
            Remove
          </button>
        </div>
      </article>
    );
  };

  const groupIds = new Set(timerGroups.map((group) => group.id));
  const ungroupedTimers = timers.filter(
    (timer) =>
      timer.type !== "incremental" ||
      timer.groupId === undefined ||
      !groupIds.has(timer.groupId),
  );
  const groupedTimers = timerGroups
    .map((group) => ({
      group,
      timers: timers.filter(
        (timer): timer is IncrementalTimer =>
          timer.type === "incremental" && timer.groupId === group.id,
      ),
    }))
    .filter((entry) => entry.timers.length > 0);

  return (
    <section aria-label="Timers" className="timer-strip">
      <header className="timer-strip__header">
        <h2>Timers</h2>
        <button type="button" onClick={() => setEditor({})}>
          + Timer
        </button>
      </header>
      {timers.length === 0 ? (
        <p className="empty-hint">No timers yet. Use + Timer to add one.</p>
      ) : (
        <>
          {ungroupedTimers.length > 0 && (
            <div className="timer-strip__list">{ungroupedTimers.map(renderTimer)}</div>
          )}
          {groupedTimers.map(({ group, timers: members }) => {
            const canDecreaseAll = members.some((timer) => timer.value > 0);
            const canIncreaseAll = members.some(
              (timer) => timer.value < Number.MAX_SAFE_INTEGER,
            );
            return (
              <section key={group.id} className="timer-group" aria-label={group.name}>
                <header className="timer-group__header">
                  <h3 className="timer-group__name">{group.name}</h3>
                  <div className="timer-group__controls">
                    <button
                      type="button"
                      aria-label="Decrease all"
                      disabled={!canDecreaseAll}
                      onClick={() =>
                        dispatch({
                          type: "ADJUST_TIMER_GROUP",
                          groupId: group.id,
                          delta: -1,
                        })
                      }
                    >
                      ↓ All
                    </button>
                    <button
                      type="button"
                      aria-label="Increase all"
                      disabled={!canIncreaseAll}
                      onClick={() =>
                        dispatch({
                          type: "ADJUST_TIMER_GROUP",
                          groupId: group.id,
                          delta: 1,
                        })
                      }
                    >
                      ↑ All
                    </button>
                  </div>
                </header>
                <div className="timer-strip__list">{members.map(renderTimer)}</div>
              </section>
            );
          })}
        </>
      )}
      {editor !== null && (
        <TimerEditor
          key={editor.timer?.id ?? "new"}
          timer={editor.timer}
          onClose={() => setEditor(null)}
        />
      )}
    </section>
  );
}
