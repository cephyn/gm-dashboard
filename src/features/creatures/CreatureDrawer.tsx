import { useState } from "react";
import { X } from "lucide-react";
import { IconButton } from "../../components/IconButton";
import { useDashboard } from "../../dashboard/DashboardContext";
import { activeSession } from "../../dashboard/document";
import type { Creature } from "../../dashboard/types";
import { CreatureEditor } from "./CreatureEditor";
import { CreatureStatBlock } from "./CreatureStatBlock";

export function CreatureDrawer() {
  const { document, dispatch } = useDashboard();
  const [editing, setEditing] = useState<Creature | null>(null);

  const session = activeSession(document);
  const openCreatures = session.openCreatureIds
    .map((creatureId) =>
      document.library.creatures.find((creature) => creature.id === creatureId),
    )
    .filter((creature): creature is Creature => creature !== undefined);

  if (openCreatures.length === 0) return null;

  const activeCreature =
    openCreatures.find(
      (creature) => creature.id === session.activeCreatureTabId,
    ) ?? openCreatures[0];
  const expanded = session.statBlockDrawerExpanded;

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
              <IconButton
                label={`Close ${creature.name}`}
                icon={X}
                onClick={() =>
                  dispatch({ type: "CLOSE_CREATURE_TAB", creatureId: creature.id })
                }
              />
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
