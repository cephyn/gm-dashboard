import { useId, useState, type FormEvent } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Modal } from "../components/Modal";
import { useDashboard } from "./DashboardContext";
import {
  activeWorkspace,
  createId,
  UNTITLED_WORKSPACE_NAME,
} from "./document";

type WorkspaceDialogKind = "save" | "rename";

export function WorkspaceBar() {
  const { document, dispatch } = useDashboard();
  const id = useId();
  const [dialog, setDialog] = useState<WorkspaceDialogKind | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const openDialog = (kind: WorkspaceDialogKind) => {
    setName(kind === "rename" ? activeWorkspace(document).name : "");
    setError(null);
    setDialog(kind);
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
    if (dialog === "save") {
      dispatch({ type: "SAVE_WORKSPACE_AS", id: createId(), name: trimmed });
    } else {
      dispatch({
        type: "RENAME_WORKSPACE",
        id: document.activeWorkspaceId,
        name: trimmed,
      });
    }
    closeDialog();
  };

  return (
    <section aria-label="Workspace" className="workspace-bar">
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
      <div className="workspace-bar__actions">
        <button
          type="button"
          onClick={() =>
            dispatch({
              type: "CREATE_WORKSPACE",
              id: createId(),
              name: UNTITLED_WORKSPACE_NAME,
            })
          }
        >
          New blank
        </button>
        <button type="button" onClick={() => openDialog("save")}>
          Save as…
        </button>
        <button type="button" onClick={() => openDialog("rename")}>
          Rename
        </button>
        <button
          type="button"
          disabled={document.workspaces.length === 1}
          onClick={() => setConfirmingDelete(true)}
        >
          Delete
        </button>
      </div>
      {dialog !== null && (
        <Modal
          title={dialog === "save" ? "Save workspace as" : "Rename workspace"}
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
                {dialog === "save" ? "Save" : "Rename"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {confirmingDelete && (
        <ConfirmDialog
          title="Delete workspace"
          message={`Delete workspace "${activeWorkspace(document).name}"? Its active tools and layout are removed. The library is not changed.`}
          confirmLabel="Delete"
          onConfirm={() => {
            dispatch({
              type: "DELETE_WORKSPACE",
              id: document.activeWorkspaceId,
            });
            setConfirmingDelete(false);
          }}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </section>
  );
}
