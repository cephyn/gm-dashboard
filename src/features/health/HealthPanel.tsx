import { useState } from "react";
import { Plus } from "lucide-react";
import { IconButton } from "../../components/IconButton";
import { useDashboard } from "../../dashboard/DashboardContext";
import { activeSession } from "../../dashboard/document";
import { TrackerCard } from "./TrackerCard";
import { TrackerEditor } from "./TrackerEditor";

export function HealthPanel() {
  const { document } = useDashboard();
  const trackers = activeSession(document).trackers;
  const [adding, setAdding] = useState(false);

  return (
    <aside aria-label="Health trackers" className="health-panel">
      <header className="health-panel__header">
        <h2>Health</h2>
        <IconButton label="+ Tracker" icon={Plus} onClick={() => setAdding(true)} />
      </header>
      {trackers.length === 0 ? (
        <p className="empty-hint">
          No health trackers yet. Use + Tracker to add one.
        </p>
      ) : (
        <div className="health-panel__list">
          {trackers.map((tracker) => (
            <TrackerCard key={tracker.id} tracker={tracker} />
          ))}
        </div>
      )}
      {adding && (
        <TrackerEditor key="new" onClose={() => setAdding(false)} />
      )}
    </aside>
  );
}
