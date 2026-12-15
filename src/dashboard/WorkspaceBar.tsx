import { useId, useState, type FormEvent } from "react";
import { FilePlus, Moon, Pencil, Save, Sun, Trash2 } from "lucide-react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { IconButton } from "../components/IconButton";
import { Modal } from "../components/Modal";
import { useDashboard } from "./DashboardContext";
import { useSystemColorMode, workspaceColorMode } from "./colorMode";
import {
  activeWorkspace,
  createId,
  UNTITLED_WORKSPACE_NAME,
} from "./document";
import { THEME_OPTIONS, workspaceTheme } from "./themes";
import type { WorkspaceTheme } from "./types";

type WorkspaceDialogKind = "save" | "rename";
type WorkspaceDialog = { kind: WorkspaceDialogKind; workspaceId: string };
type DeleteTarget = { id: string; name: string };

export function WorkspaceBar() {
  const { document, dispatch } = useDashboard();
  const id = useId();
  const [dialog, setDialog] = useState<WorkspaceDialog | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const active = activeWorkspace(document);
  const theme = workspaceTheme(active);
  const systemMode = useSystemColorMode();
  const colorMode = workspaceColorMode(active, systemMode);

  const openDialog = (kind: WorkspaceDialogKind) => {
    const workspace = activeWorkspace(document);
    setName(kind === "rename" ? workspace.name : "");
    setError(null);
    setDialog({ kind, workspaceId: workspace.id });
  };

  const closeDialog = () => {
    setDialog(null);
    setName("");
    setError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (dialog === null) return;
    const trimmed = name.trim();
    if (trimmed === "") {
      setError("Workspace name is required.");
      return;
    }
    if (dialog.kind === "save") {
      dispatch({ type: "SAVE_WORKSPACE_AS", id: createId(), name: trimmed });
    } else {
      dispatch({
        type: "RENAME_WORKSPACE",
        id: dialog.workspaceId,
        name: trimmed,
      });
    }
    closeDialog();
  };

  return (
    <section aria-label="Workspace controls" className="workspace-bar">
      <h2 className="sidebar__heading">Workspace</h2>
      <select
        aria-label="Workspace"
        value={document.activeWorkspaceId}
        onChange={(event) =>
          dispatch({ type: "SWITCH_WORKSPACE", id: event.target.value })
        }
      >
        {document.workspaces.map((workspace) => (
          <option key={workspace.id} value={workspace.id}>
            {workspace.name}
          </option>
        ))}
      </select>
      <label className="workspace-bar__label" htmlFor={`${id}-theme`}>
        Theme
      </label>
      <div className="workspace-bar__theme-controls">
        <select
          id={`${id}-theme`}
          value={theme}
          onChange={(event) =>
            dispatch({
              type: "SET_WORKSPACE_THEME",
              id: document.activeWorkspaceId,
              theme: event.target.value as WorkspaceTheme,
            })
          }
        >
          {THEME_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          role="switch"
          aria-checked={colorMode === "dark"}
          aria-label="Dark mode"
          title={colorMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="mode-switch"
          onClick={() =>
            dispatch({
              type: "SET_WORKSPACE_COLOR_MODE",
              id: document.activeWorkspaceId,
              mode: colorMode === "dark" ? "light" : "dark",
            })
          }
        >
          <Sun
            size={14}
            aria-hidden="true"
            className="mode-switch__icon mode-switch__icon--sun"
          />
          <span className="mode-switch__thumb" aria-hidden="true" />
          <Moon
            size={14}
            aria-hidden="true"
            className="mode-switch__icon mode-switch__icon--moon"
          />
        </button>
      </div>
      <div className="workspace-bar__actions">
        <IconButton
          label="New blank"
          icon={FilePlus}
          onClick={() =>
            dispatch({
              type: "CREATE_WORKSPACE",
              id: createId(),
              name: UNTITLED_WORKSPACE_NAME,
            })
          }
        />
        <IconButton
          label="Save as…"
          icon={Save}
          onClick={() => openDialog("save")}
        />
        <IconButton
          label="Rename"
          icon={Pencil}
          onClick={() => openDialog("rename")}
        />
        <IconButton
          label="Delete"
          icon={Trash2}
          tone="danger"
          disabled={document.workspaces.length === 1}
          onClick={() => {
            const workspace = activeWorkspace(document);
            setDeleteTarget({ id: workspace.id, name: workspace.name });
          }}
        />
      </div>
      {dialog !== null && (
        <Modal
          title={dialog.kind === "save" ? "Save workspace as" : "Rename workspace"}
          onClose={closeDialog}
        >
          <form className="workspace-dialog" onSubmit={handleSubmit} noValidate>
            {error !== null && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="form-field">
              <label htmlFor={`${id}-name`}>Workspace name</label>
              <input
                id={`${id}-name`}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="confirm-dialog__actions">
              <button type="button" onClick={closeDialog}>
                Cancel
              </button>
              <button type="submit">
                {dialog.kind === "save" ? "Save" : "Rename"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {deleteTarget !== null && (
        <ConfirmDialog
          title="Delete workspace"
          message={`Delete workspace "${deleteTarget.name}"? Its active tools and layout are removed. The library is not changed.`}
          confirmLabel="Delete"
          onConfirm={() => {
            dispatch({
              type: "DELETE_WORKSPACE",
              id: deleteTarget.id,
            });
            setDeleteTarget(null);
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </section>
  );
}
