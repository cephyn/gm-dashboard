import { useEffect, useState } from "react";
import {
  BookOpen,
  HeartMinus,
  HeartPlus,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { IconButton } from "../../components/IconButton";
import { useDashboard } from "../../dashboard/DashboardContext";
import type { HealthTracker } from "../../dashboard/types";
import { TrackerEditor } from "./TrackerEditor";

export type TrackerCardProps = {
  tracker: HealthTracker;
};

export function TrackerCard({ tracker }: TrackerCardProps) {
  const { document, dispatch } = useDashboard();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(tracker.current));

  useEffect(() => {
    setDraft(String(tracker.current));
  }, [tracker.current]);

  const creature =
    tracker.creatureId === undefined
      ? undefined
      : document.library.creatures.find(
          (candidate) => candidate.id === tracker.creatureId,
        );

  const ratio =
    tracker.max > 0
      ? Math.min(1, Math.max(0, tracker.current / tracker.max))
      : 0;
  const percent = ratio * 100;

  const handleCurrentChange = (value: string) => {
    setDraft(value);
    if (value.trim() === "") return;
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    dispatch({
      type: "UPDATE_TRACKER",
      tracker: { ...tracker, current: parsed },
    });
  };

  return (
    <article id={`item-${tracker.id}`} className="tracker-card">
      <header className="tracker-card__header">
        <h3 className="tracker-name">{tracker.name}</h3>
        <span className="tracker-values">
          {`${tracker.current} / ${tracker.max} ${tracker.poolLabel}`}
        </span>
      </header>
      <div
        className="tracker-bar"
        role="progressbar"
        aria-label={`${tracker.poolLabel} bar for ${tracker.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className="tracker-bar__fill" style={{ width: `${percent}%` }} />
      </div>
      {tracker.note !== "" && <p className="tracker-note">{tracker.note}</p>}
      <div className="tracker-card__controls">
        <IconButton
          label={`Damage ${tracker.name} by ${tracker.step}`}
          icon={HeartMinus}
          onClick={() =>
            dispatch({
              type: "ADJUST_TRACKER",
              id: tracker.id,
              delta: -tracker.step,
            })
          }
        />
        <IconButton
          label={`Heal ${tracker.name} by ${tracker.step}`}
          icon={HeartPlus}
          onClick={() =>
            dispatch({
              type: "ADJUST_TRACKER",
              id: tracker.id,
              delta: tracker.step,
            })
          }
        />
        <IconButton
          label="Reset"
          icon={RotateCcw}
          onClick={() => dispatch({ type: "RESET_TRACKER", id: tracker.id })}
        />
        <label className="tracker-current">
          <span>Current</span>
          <input
            aria-label={`Current ${tracker.poolLabel} for ${tracker.name}`}
            value={draft}
            inputMode="numeric"
            onChange={(event) => handleCurrentChange(event.target.value)}
            onBlur={() => setDraft(String(tracker.current))}
          />
        </label>
        <IconButton
          label="Edit"
          icon={Pencil}
          onClick={() => setEditing(true)}
        />
        <IconButton
          label="Remove"
          icon={Trash2}
          tone="danger"
          onClick={() => dispatch({ type: "REMOVE_TRACKER", id: tracker.id })}
        />
        {creature !== undefined && (
          <IconButton
            label="Open stat block"
            icon={BookOpen}
            onClick={() =>
              dispatch({ type: "OPEN_CREATURE_TAB", creatureId: creature.id })
            }
          />
        )}
      </div>
      {editing && (
        <TrackerEditor
          key={tracker.id}
          tracker={tracker}
          onClose={() => setEditing(false)}
        />
      )}
    </article>
  );
}
