import { useState } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useDashboard } from "../../dashboard/DashboardContext";
import type { Creature } from "../../dashboard/types";
import { CreatureEditor } from "./CreatureEditor";

export type CreatureSidebarPanelProps = {
  onClose: () => void;
};

export function CreatureSidebarPanel({ onClose }: CreatureSidebarPanelProps) {
  const { document, dispatch } = useDashboard();
  const creatures = document.library.creatures;
  const [editor, setEditor] = useState<{ creature?: Creature } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Creature | null>(null);

  const handleConfirmDelete = () => {
    if (pendingDelete === null) return;
    dispatch({ type: "DELETE_CREATURE", id: pendingDelete.id });
    setPendingDelete(null);
  };

  return (
    <div className="sidebar-panel">
      <header className="sidebar-panel__header">
        <h3>Creature library</h3>
        <button type="button" onClick={onClose}>
          Close panel
        </button>
      </header>
      <button type="button" onClick={() => setEditor({})}>
        New creature
      </button>
      {creatures.length === 0 ? (
        <p className="empty-hint">No creatures yet. Use New creature to add one.</p>
      ) : (
        <ul className="creature-list">
          {creatures.map((creature) => (
            <li key={creature.id} className="creature-list-item">
              <span className="creature-list-item__name">{creature.name}</span>
              <button
                type="button"
                aria-label={`Open ${creature.name} stat block`}
                onClick={() =>
                  dispatch({ type: "OPEN_CREATURE_TAB", creatureId: creature.id })
                }
              >
                Open
              </button>
              <button
                type="button"
                aria-label={`Edit ${creature.name}`}
                onClick={() => setEditor({ creature })}
              >
                Edit
              </button>
              <button
                type="button"
                aria-label={`Delete ${creature.name}`}
                onClick={() => setPendingDelete(creature)}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      {editor !== null && (
        <CreatureEditor
          key={editor.creature?.id ?? "new"}
          creature={editor.creature}
          onClose={() => setEditor(null)}
        />
      )}
      {pendingDelete !== null && (
        <ConfirmDialog
          title="Delete creature"
          message={`Delete "${pendingDelete.name}" from the library? Its stat block tab will close and linked trackers will stay.`}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}
