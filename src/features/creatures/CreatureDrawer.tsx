import { useState } from "react";
import { useDashboard } from "../../dashboard/DashboardContext";
import { activeSession } from "../../dashboard/document";
import type { Creature } from "../../dashboard/types";
import { CreatureEditor } from "./CreatureEditor";
import { CreatureStatBlock } from "./CreatureStatBlock";

export function CreatureDrawer() {
  const { document, dispatch } = useDashboard();
  const [editing, setEditing] = useState<Creature | null>(null);

  const openCreatures = activeSession(document).openCreatureIds
    .map((creatureId) =>
      document.library.creatures.find((creature) => creature.id === creatureId),
    )
    .filter((creature): creature is Creature => creature !== undefined);

  if (openCreatures.length === 0) return null;

  const activeCreature =
    openCreatures.find(
      (creature) => creature.id === activeSession(document).activeCreatureTabId,
    ) ?? openCreatures[0];
  const expanded = activeSession(document).statBlockDrawerExpanded;

  return (
    <section aria-label="Creature stat blocks" className="creature-drawer">
      <div role="tablist" className="creature-drawer__tabs">
        {openCreatures.map((creature) => {
          const isActive = creature.id === activeCreature.id;
          return (
            <div key={creature.id} className="creature-drawer__tab">
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() =>
                  dispatch(
                    isActive
                      ? { type: "TOGGLE_CREATURE_DRAWER" }
                      : { type: "SELECT_CREATURE_TAB", creatureId: creature.id },
                  )
                }
              >
                {creature.name}
              </button>
              <button
                type="button"
                aria-label={`Close ${creature.name}`}
                onClick={() =>
                  dispatch({ type: "CLOSE_CREATURE_TAB", creatureId: creature.id })
                }
              >
                Close
              </button>
            </div>
          );
        })}
      </div>
      {expanded && (
        <div
          role="tabpanel"
          aria-label={activeCreature.name}
          className="creature-drawer__panel"
        >
          <CreatureStatBlock creature={activeCreature} onEdit={setEditing} />
        </div>
      )}
      {editing !== null && (
        <CreatureEditor
          key={editing.id}
          creature={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}
