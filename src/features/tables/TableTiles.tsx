import { Dices, X } from "lucide-react";
import { IconButton } from "../../components/IconButton";
import { useDashboard } from "../../dashboard/DashboardContext";
import { activeSession } from "../../dashboard/document";
import type { RandomTable } from "../../dashboard/types";
import { pickWeightedEntry } from "../../dashboard/weightedRoll";

export function TableTiles() {
  const { document, dispatch } = useDashboard();
  const { activeTableIds, tableResults } = activeSession(document);
  const activeTables = activeTableIds
    .map((id) => document.library.tables.find((table) => table.id === id))
    .filter((table): table is RandomTable => table !== undefined);

  return (
    <section aria-label="Random tables" className="table-tiles">
      <header className="table-tiles__header">
        <h2>Random tables</h2>
      </header>
      {activeTables.length === 0 ? (
        <p className="empty-hint">No active tables. Add one from the sidebar.</p>
      ) : (
        <div className="table-tiles__list">
          {activeTables.map((table) => {
            const result = tableResults[table.id];
            const handleRoll = () => {
              const entry = pickWeightedEntry(table.entries);
              if (entry === null) return;
              dispatch({
                type: "SET_TABLE_RESULT",
                tableId: table.id,
                result: {
                  entryId: entry.id,
                  text: entry.text,
                  rolledAt: Date.now(),
                },
              });
            };
            return (
              <article
                key={table.id}
                id={`item-${table.id}`}
                data-testid={`table-tile-${table.id}`}
                className="table-tile"
              >
                <h3 className="table-tile__name">{table.name}</h3>
                {table.description !== "" && (
                  <p className="table-tile__description">
                    {table.description}
                  </p>
                )}
                {result !== undefined && (
                  <p className="table-tile__result">{result.text}</p>
                )}
                <div className="table-tile__controls">
                  <IconButton
                    label={result !== undefined ? "Roll again" : "Roll"}
                    icon={Dices}
                    onClick={handleRoll}
                  />
                  <IconButton
                    label={`Remove table ${table.name}`}
                    icon={X}
                    onClick={() =>
                      dispatch({
                        type: "REMOVE_ACTIVE_TABLE",
                        tableId: table.id,
                      })
                    }
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
