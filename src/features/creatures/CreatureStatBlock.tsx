import { HeartPlus, Pencil } from "lucide-react";
import { IconButton } from "../../components/IconButton";
import { createTrackerFromCreature } from "../../dashboard/document";
import { useDashboard } from "../../dashboard/DashboardContext";
import type { Creature } from "../../dashboard/types";

export type CreatureStatBlockProps = {
  creature: Creature;
  onEdit: (creature: Creature) => void;
};

export function CreatureStatBlock({ creature, onEdit }: CreatureStatBlockProps) {
  const { dispatch } = useDashboard();
  const system = creature.system?.trim() ?? "";
  const library = creature.library?.trim() ?? "";
  const notes = creature.notes.trim();

  return (
    <article className="creature-stat-block">
      <header className="creature-stat-block__header">
        <h3>{creature.name}</h3>
        {system !== "" && <p className="creature-stat-block__system">{system}</p>}
        {library !== "" && (
          <p className="creature-stat-block__library">{`Library: ${library}`}</p>
        )}
        {creature.tags.length > 0 && (
          <ul className="creature-stat-block__tags" aria-label="Creature tags">
            {creature.tags.map((tag, index) => (
              <li key={`${tag}-${index}`}>{tag}</li>
            ))}
          </ul>
        )}
      </header>
      {creature.maxHp !== undefined && (
        <p className="creature-stat-block__max-hp">{`Max HP: ${creature.maxHp}`}</p>
      )}
      {creature.fields.length > 0 && (
        <dl className="creature-stat-block__fields">
          {creature.fields.map((field) => (
            <div key={field.id} className="creature-stat-block__field">
              <dt>{field.label}</dt>
              <dd>{field.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {notes !== "" && <p className="creature-stat-block__notes">{notes}</p>}
      <div className="creature-stat-block__actions">
        <IconButton
          label="Edit"
          icon={Pencil}
          onClick={() => onEdit(creature)}
        />
        <IconButton
          label="Track HP"
          icon={HeartPlus}
          onClick={() =>
            dispatch({
              type: "ADD_TRACKER",
              tracker: createTrackerFromCreature(creature),
            })
          }
        />
      </div>
    </article>
  );
}
