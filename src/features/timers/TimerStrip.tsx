import { useEffect, useRef, useState } from "react";
import { useDashboard } from "../../dashboard/DashboardContext";
import {
  ADJUST_STEP_MS,
  formatDuration,
  timerRemainingMs,
} from "../../dashboard/timerMath";
import type { Timer, TimerStatus } from "../../dashboard/types";
import { playChime } from "./chime";
import { TimerEditor } from "./TimerEditor";

export function TimerStrip() {
  const { document, dispatch, now } = useDashboard();
  const timers = document.session.timers;
  const [editor, setEditor] = useState<{ timer?: Timer } | null>(null);
  const previousStatusesRef = useRef<Map<string, TimerStatus> | null>(null);

  useEffect(() => {
    const previous = previousStatusesRef.current;
    previousStatusesRef.current = new Map(
      timers.map((timer) => [timer.id, timer.status]),
    );
    if (previous === null) return;

    const finishedUnmuted = timers.some(
      (timer) =>
        previous.get(timer.id) === "running" &&
        timer.status === "finished" &&
        !timer.muted,
    );
    if (finishedUnmuted) {
      playChime();
    }
  }, [timers]);

  const handleStartPause = (timer: Timer) => {
    if (timer.status === "running") {
      dispatch({ type: "PAUSE_TIMER", id: timer.id, now: Date.now() });
    } else if (timer.status === "idle" || timer.status === "paused") {
      dispatch({ type: "START_TIMER", id: timer.id, now: Date.now() });
    }
  };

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
        <div className="timer-strip__list">
          {timers.map((timer) => {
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
                  <span className="timer-display">{formatDuration(displayMs)}</span>
                  {isFinished && (
                    <span className="timer-badge timer-badge--done">Done</span>
                  )}
                  {timer.muted && <span className="timer-badge">Muted</span>}
                </div>
                <div className="timer-item__controls">
                  <button
                    type="button"
                    disabled={isFinished}
                    onClick={() => handleStartPause(timer)}
                  >
                    {isRunning ? "Pause" : "Start"}
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: "RESET_TIMER", id: timer.id })}
                  >
                    Reset
                  </button>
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
                  <button type="button" onClick={() => setEditor({ timer })}>
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      dispatch({ type: "TOGGLE_TIMER_MUTED", id: timer.id })
                    }
                  >
                    {timer.muted ? "Unmute" : "Mute"}
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: "REMOVE_TIMER", id: timer.id })}
                  >
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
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
