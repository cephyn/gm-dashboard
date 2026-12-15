import { useState } from "react";
import { Check, Download, Pencil, Plus, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { IconButton } from "../../components/IconButton";
import { CsvImportButton, type CsvFileInput } from "../../components/CsvImportButton";
import {
  ImportConflictDialog,
  type ImportConflictChoice,
} from "../../components/ImportConflictDialog";
import { useDashboard } from "../../dashboard/DashboardContext";
import { activeSession, createRandomTable } from "../../dashboard/document";
import type { TableImport } from "../../dashboard/reducer";
import type { RandomTable, RandomTableEntry } from "../../dashboard/types";
import { parseTableCsv } from "./csvImport";
import {
  TABLE_CSV_TEMPLATE_FILENAME,
  tableCsvTemplateHref,
} from "./csvTemplate";
import { TableEditor } from "./TableEditor";

export type TableSidebarPanelProps = {
  onClose: () => void;
};

type ParsedTableFile = {
  name: string;
  entries: RandomTableEntry[];
};

type PendingTableImport = {
  files: ParsedTableFile[];
  conflicts: string[];
  choices: Record<string, ImportConflictChoice>;
};

export function TableSidebarPanel({ onClose }: TableSidebarPanelProps) {
  const { document, dispatch } = useDashboard();
  const tables = document.library.tables;
  const activeTableIds = activeSession(document).activeTableIds;
  const [editor, setEditor] = useState<{ table?: RandomTable } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<RandomTable | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importStatus, setImportStatus] = useState("");
  const [pendingImport, setPendingImport] = useState<PendingTableImport | null>(
    null,
  );

  const handleConfirmDelete = () => {
    if (pendingDelete === null) return;
    dispatch({ type: "DELETE_TABLE", id: pendingDelete.id });
    setPendingDelete(null);
  };

  const dispatchImport = (
    files: ParsedTableFile[],
    choices: Record<string, ImportConflictChoice>,
  ) => {
    const imports: TableImport[] = files.map((file) => {
      const existing = tables.find(
        (table) =>
          table.name.trim().toLowerCase() === file.name.toLowerCase(),
      );
      const choice = choices[file.name];
      if (existing !== undefined && choice !== undefined) {
        return { mode: choice, tableId: existing.id, entries: file.entries };
      }
      return {
        mode: "create",
        table: createRandomTable({ name: file.name, entries: file.entries }),
      };
    });
    dispatch({ type: "IMPORT_TABLES", imports });
    setImportStatus(
      `Imported ${files.length} CSV ${files.length === 1 ? "file" : "files"}.`,
    );
  };

  const handleImportFiles = (files: CsvFileInput[]) => {
    setImportErrors([]);
    setImportStatus("");
    setPendingImport(null);

    const parsedFiles: ParsedTableFile[] = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        const parsed = parseTableCsv(file.filename, file.text);
        parsedFiles.push({ name: parsed.name, entries: parsed.entries });
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }
    }

    if (errors.length === 0) {
      const seen = new Map<string, string>();
      for (const file of parsedFiles) {
        const key = file.name.toLowerCase();
        const firstName = seen.get(key);
        if (firstName !== undefined) {
          errors.push(`Multiple files use the table name "${firstName}".`);
          break;
        }
        seen.set(key, file.name);
      }
    }

    if (errors.length > 0) {
      setImportErrors(errors);
      return;
    }

    const conflicts = parsedFiles.filter((file) =>
      tables.some(
        (table) =>
          table.name.trim().toLowerCase() === file.name.toLowerCase(),
      ),
    );
    if (conflicts.length > 0) {
      const choices: Record<string, ImportConflictChoice> = {};
      for (const conflict of conflicts) {
        choices[conflict.name] = "replace";
      }
      setPendingImport({
        files: parsedFiles,
        conflicts: conflicts.map((conflict) => conflict.name),
        choices,
      });
      return;
    }

    dispatchImport(parsedFiles, {});
  };

  const handleConfirmImport = () => {
    if (pendingImport === null) return;
    const { files, choices } = pendingImport;
    setPendingImport(null);
    dispatchImport(files, choices);
  };

  return (
    <div className="sidebar-panel">
      <header className="sidebar-panel__header">
        <h3>Random tables</h3>
        <IconButton label="Close panel" icon={X} onClick={onClose} />
      </header>
      <div className="sidebar-panel__actions">
        <IconButton
          label="New table"
          icon={Plus}
          onClick={() => setEditor({})}
        />
        <CsvImportButton
          inputLabel="Import tables CSV file"
          onFiles={handleImportFiles}
          onError={(message) => {
            setImportStatus("");
            setImportErrors([message]);
          }}
        />
        <a
          href={tableCsvTemplateHref()}
          download={TABLE_CSV_TEMPLATE_FILENAME}
          className="icon-button"
          aria-label="Download CSV template"
          title="Rename the downloaded file to name the random table."
          onClick={() =>
            setImportStatus(
              "Template download started. Check your Downloads folder for My Table.csv.",
            )
          }
        >
          <Download size={16} strokeWidth={2} aria-hidden="true" />
        </a>
      </div>
      {importErrors.length > 0 && (
        <div className="form-error" role="alert">
          {importErrors.map((message, index) => (
            <p key={`${message}-${index}`}>{message}</p>
          ))}
        </div>
      )}
      {importStatus !== "" && (
        <p className="import-status" role="status">
          {importStatus}
        </p>
      )}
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
                  <IconButton label="Active" icon={Check} disabled />
                ) : (
                  <IconButton
                    label={`Add ${table.name} to main panel`}
                    icon={Plus}
                    onClick={() =>
                      dispatch({ type: "ADD_ACTIVE_TABLE", tableId: table.id })
                    }
                  />
                )}
                <IconButton
                  label={`Edit ${table.name}`}
                  icon={Pencil}
                  onClick={() => setEditor({ table })}
                />
                <IconButton
                  label={`Delete ${table.name}`}
                  icon={Trash2}
                  tone="danger"
                  onClick={() => setPendingDelete(table)}
                />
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
      {pendingImport !== null && (
        <ImportConflictDialog
          names={pendingImport.conflicts}
          choices={pendingImport.choices}
          onChoiceChange={(name, choice) =>
            setPendingImport((current) =>
              current === null
                ? null
                : {
                    ...current,
                    choices: { ...current.choices, [name]: choice },
                  },
            )
          }
          onConfirm={handleConfirmImport}
          onCancel={() => setPendingImport(null)}
        />
      )}
    </div>
  );
}
