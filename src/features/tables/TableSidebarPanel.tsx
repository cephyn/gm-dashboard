import { useState } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useDashboard } from "../../dashboard/DashboardContext";
import { activeSession } from "../../dashboard/document";
import type { RandomTable } from "../../dashboard/types";
import { TableEditor } from "./TableEditor";

export type TableSidebarPanelProps = {
  onClose: () => void;
};

export function TableSidebarPanel({ onClose }: TableSidebarPanelProps) {
  const { document, dispatch } = useDashboard();
  const tables = document.library.tables;
  const activeTableIds = activeSession(document).activeTableIds;
  const [editor, setEditor] = useState<{ table?: RandomTable } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<RandomTable | null>(null);

  const handleConfirmDelete = () => {
    if (pendingDelete === null) return;
    dispatch({ type: "DELETE_TABLE", id: pendingDelete.id });
    setPendingDelete(null);
  };

  return (
    <div className="sidebar-panel">
      <header className="sidebar-panel__header">
        <h3>Random tables</h3>
        <button type="button" onClick={onClose}>
          Close panel
        </button>
      </header>
      <button type="button" onClick={() => setEditor({})}>
        New table
      </button>
      {tables.length === 0 ? (
        <p className="empty-hint">No tables yet. Use New table to add one.</p>
      ) : (
        <ul className="table-list">
          {tables.map((table) => {
            const isActive = activeTableIds.includes(table.id);
            return (
              <li key={table.id} className="table-list-item">
                <span className="table-list-item__name">{table.name}</span>
                {isActive ? (
                  <button type="button" disabled>
                    Active
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      dispatch({ type: "ADD_ACTIVE_TABLE", tableId: table.id })
                    }
                  >
                    {`Add ${table.name} to main panel`}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Edit ${table.name}`}
                  onClick={() => setEditor({ table })}
                >
                  Edit
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${table.name}`}
                  onClick={() => setPendingDelete(table)}
                >
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {editor !== null && (
        <TableEditor
          key={editor.table?.id ?? "new"}
          table={editor.table}
          onClose={() => setEditor(null)}
        />
      )}
      {pendingDelete !== null && (
        <ConfirmDialog
          title="Delete table"
          message={`Delete "${pendingDelete.name}" from the library? Its active tile and latest result will also be removed.`}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}
