import { useId, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { IconButton } from "../../components/IconButton";
import { createTracker } from "../../dashboard/document";
import { useDashboard } from "../../dashboard/DashboardContext";

export type HealthSidebarPanelProps = {
  onClose: () => void;
};

export function HealthSidebarPanel({ onClose }: HealthSidebarPanelProps) {
  const { dispatch } = useDashboard();
  const id = useId();
  const [name, setName] = useState("");
  const [maxHp, setMaxHp] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName === "") {
      setError("Tracker name is required.");
      return;
    }
    const max = maxHp.trim() === "" ? null : Number(maxHp);
    if (max === null || !Number.isFinite(max) || max < 0) {
      setError("Enter a valid max value of 0 or greater.");
      return;
    }
    setError(null);
    dispatch({
      type: "ADD_TRACKER",
      tracker: createTracker({
        name: trimmedName,
        poolLabel: "HP",
        current: max,
        max,
        step: 1,
      }),
    });
    setName("");
    setMaxHp("");
  };

  return (
    <div className="sidebar-panel">
      <header className="sidebar-panel__header">
        <h3>Health tracker</h3>
        <IconButton label="Close panel" icon={X} onClick={onClose} />
      </header>
      <form className="health-form" onSubmit={handleSubmit} noValidate>
        {error !== null && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-field">
          <label htmlFor={`${id}-name`}>Tracker name</label>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-max`}>Max HP</label>
          <input
            id={`${id}-max`}
            value={maxHp}
            inputMode="numeric"
            onChange={(event) => setMaxHp(event.target.value)}
          />
        </div>
        <button type="submit">Add tracker</button>
      </form>
    </div>
  );
}
