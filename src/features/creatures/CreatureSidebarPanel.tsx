import { useId, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { IconButton } from "../../components/IconButton";
import { CsvImportButton, type CsvFileInput } from "../../components/CsvImportButton";
import {
  ImportConflictDialog,
  type ImportConflictChoice,
} from "../../components/ImportConflictDialog";
import { useDashboard } from "../../dashboard/DashboardContext";
import type { CreatureImport } from "../../dashboard/reducer";
import type { Creature } from "../../dashboard/types";
import { parseCreatureCsv } from "./csvImport";
import {
  CREATURE_CSV_TEMPLATE_FILENAME,
  creatureCsvTemplateHref,
} from "./csvTemplate";
import { CreatureEditor } from "./CreatureEditor";

export type CreatureSidebarPanelProps = {
  onClose: () => void;
};

type ParsedCreatureFile = {
  library: string;
  creatures: Creature[];
};

type PendingCreatureImport = {
  files: ParsedCreatureFile[];
  conflicts: string[];
  choices: Record<string, ImportConflictChoice>;
};

type CreatureGroup = {
  label: string;
  creatures: Creature[];
};

function groupCreatures(creatures: Creature[]): CreatureGroup[] | null {
  const hasLibrary = creatures.some(
    (creature) => (creature.library?.trim() ?? "") !== "",
  );
  if (!hasLibrary) return null;

  const groups = new Map<string, Creature[]>();
  const unassigned: Creature[] = [];
  for (const creature of creatures) {
    const library = creature.library?.trim() ?? "";
    if (library === "") {
      unassigned.push(creature);
      continue;
    }
    const existing = groups.get(library);
    if (existing === undefined) {
      groups.set(library, [creature]);
    } else {
      existing.push(creature);
    }
  }

  const result = Array.from(groups, ([label, group]) => ({
    label,
    creatures: group,
  }));
  if (unassigned.length > 0) {
    result.push({ label: "No library", creatures: unassigned });
  }
  return result;
}

export function CreatureSidebarPanel({ onClose }: CreatureSidebarPanelProps) {
  const { document, dispatch } = useDashboard();
  const creatures = document.library.creatures;
  const groups = groupCreatures(creatures);
  const [editor, setEditor] = useState<{ creature?: Creature } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Creature | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importStatus, setImportStatus] = useState("");
  const [pendingImport, setPendingImport] =
    useState<PendingCreatureImport | null>(null);
  const groupIdPrefix = useId();
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    () => new Set(),
  );

  const toggleGroup = (label: string) => {
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(label)) {
        next.delete(label);
      } else {
        next.add(label);
      }
      return next;
    });
  };

  const handleConfirmDelete = () => {
    if (pendingDelete === null) return;
    dispatch({ type: "DELETE_CREATURE", id: pendingDelete.id });
    setPendingDelete(null);
  };

  const existingLibraryName = (library: string): string | undefined => {
    const key = library.trim().toLowerCase();
    return creatures
      .find(
        (creature) =>
          (creature.library?.trim().toLowerCase() ?? "") === key,
      )
      ?.library?.trim();
  };

  const dispatchImport = (
    files: ParsedCreatureFile[],
    choices: Record<string, ImportConflictChoice>,
  ) => {
    const imports: CreatureImport[] = files.map((file) => {
      const existingName = existingLibraryName(file.library);
      const choice = choices[file.library];
      if (existingName !== undefined && choice !== undefined) {
        return {
          library: existingName,
          creatures: file.creatures,
          mode: choice,
        };
      }
      return {
        library: file.library,
        creatures: file.creatures,
        mode: "create",
      };
    });
    dispatch({ type: "IMPORT_CREATURES", imports });
    setImportStatus(
      `Imported ${files.length} CSV ${files.length === 1 ? "file" : "files"}.`,
    );
  };

  const handleImportFiles = (files: CsvFileInput[]) => {
    setImportErrors([]);
    setImportStatus("");
    setPendingImport(null);

    const parsedFiles: ParsedCreatureFile[] = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        const parsed = parseCreatureCsv(file.filename, file.text);
        parsedFiles.push({
          library: parsed.library,
          creatures: parsed.creatures,
        });
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }
    }

    if (errors.length === 0) {
      const seen = new Map<string, string>();
      for (const file of parsedFiles) {
        const key = file.library.toLowerCase();
        const firstName = seen.get(key);
        if (firstName !== undefined) {
          errors.push(
            `Multiple files use the creature library "${firstName}".`,
          );
          break;
        }
        seen.set(key, file.library);
      }
    }

    if (errors.length > 0) {
      setImportErrors(errors);
      return;
    }

    const conflicts = parsedFiles.filter(
      (file) => existingLibraryName(file.library) !== undefined,
    );
    if (conflicts.length > 0) {
      const choices: Record<string, ImportConflictChoice> = {};
      for (const conflict of conflicts) {
        choices[conflict.library] = "replace";
      }
      setPendingImport({
        files: parsedFiles,
        conflicts: conflicts.map((conflict) => conflict.library),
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

  const renderCreatureItems = (
    items: Creature[],
    options?: { id?: string; hidden?: boolean },
  ) => (
    <ul
      id={options?.id}
      hidden={options?.hidden}
      className="creature-list"
    >
      {items.map((creature) => (
        <li key={creature.id} className="creature-list-item">
          <span className="creature-list-item__name">{creature.name}</span>
          <IconButton
            label={`Open ${creature.name} stat block`}
            icon={BookOpen}
            onClick={() =>
              dispatch({ type: "OPEN_CREATURE_TAB", creatureId: creature.id })
            }
          />
          <IconButton
            label={`Edit ${creature.name}`}
            icon={Pencil}
            onClick={() => setEditor({ creature })}
          />
          <IconButton
            label={`Delete ${creature.name}`}
            icon={Trash2}
            tone="danger"
            onClick={() => setPendingDelete(creature)}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="sidebar-panel">
      <header className="sidebar-panel__header">
        <h3>Creature library</h3>
        <IconButton label="Close panel" icon={X} onClick={onClose} />
      </header>
      <div className="sidebar-panel__actions">
        <IconButton
          label="New creature"
          icon={Plus}
          onClick={() => setEditor({})}
        />
        <CsvImportButton
          inputLabel="Import creatures CSV file"
          onFiles={handleImportFiles}
          onError={(message) => {
            setImportStatus("");
            setImportErrors([message]);
          }}
        />
        <a
          href={creatureCsvTemplateHref()}
          download={CREATURE_CSV_TEMPLATE_FILENAME}
          className="icon-button"
          aria-label="Download CSV template"
          title="Rename the downloaded file to name the creature library."
          onClick={() =>
            setImportStatus(
              "Template download started. Check your Downloads folder for My Creatures.csv.",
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
      {creatures.length === 0 ? (
        <p className="empty-hint">No creatures yet. Use New creature to add one.</p>
      ) : groups === null ? (
        renderCreatureItems(creatures)
      ) : (
        <div className="creature-groups">
          {groups.map((group, index) => {
            const isExpanded = !collapsedGroups.has(group.label);
            const listId = `${groupIdPrefix}-group-${index}`;
            return (
              <section
                key={group.label}
                className="creature-group"
                aria-label={`${group.label} creatures`}
              >
                <header className="creature-group__header">
                  <IconButton
                    label={
                      isExpanded
                        ? `Collapse ${group.label}`
                        : `Expand ${group.label}`
                    }
                    icon={isExpanded ? ChevronDown : ChevronRight}
                    aria-expanded={isExpanded}
                    aria-controls={listId}
                    onClick={() => toggleGroup(group.label)}
                  />
                  <h4 className="creature-group__heading">
                    {`${group.label} (${group.creatures.length})`}
                  </h4>
                </header>
                {renderCreatureItems(group.creatures, {
                  id: listId,
                  hidden: !isExpanded,
                })}
              </section>
            );
          })}
        </div>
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
