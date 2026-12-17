import { useState, type FC, type ReactElement, type FormEvent } from "react";
import { Dialog } from "../../ui/Dialog";
import { Button } from "../../ui/Button";
import { FolderIcon } from "../../ui/icons";

export interface ChangeSaveLocationModalProps {
  currentPath: string;
  onConfirmPath: (nextPath: string) => Promise<void>;
  onClose: () => void;
}

export const ChangeSaveLocationModal: FC<ChangeSaveLocationModalProps> = ({
  currentPath,
  onConfirmPath,
  onClose
}): ReactElement => {
  const [nextPath, setNextPath] = useState<string>(() =>
    currentPath.includes("\\") ? `${currentPath}-recipes` : `${currentPath}/custom-recipes`
  );
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const trimmed = nextPath.trim();
    if (!trimmed) {
      setError("Enter a save location path or name.");
      return;
    }
    if (trimmed === currentPath) {
      setError("Choose a different save location from the current folder.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirmPath(trimmed);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update save location");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      isOpen
      onClose={onClose}
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <FolderIcon width={20} height={20} />
          Change Recipe Save Location
        </span>
      }
      maxWidth={480}
    >
      <form
        onSubmit={(e): void => {
          void handleSubmit(e);
        }}
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}
      >
        <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--muted)", lineHeight: 1.5 }}>
          Choose where OpenRecipeBook stores your <code>.recipe.json</code> files. After switching, you can transfer files from the old location in one click.
        </p>

        <div style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>
          <strong>Current location:</strong>{" "}
          <span style={{ fontFamily: "var(--font-mono)" }}>{currentPath}</span>
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.875rem", fontWeight: 600 }}>
          New Save Location
          <input
            type="text"
            data-testid="change_location.path_input"
            value={nextPath}
            onChange={(e): void => setNextPath(e.target.value)}
            placeholder="e.g. Documents/MyRecipes"
            autoFocus
            style={{
              padding: "var(--px-10) var(--px-12)",
              borderRadius: "var(--radius-sm)",
              border: "var(--px-1) solid var(--border)",
              background: "var(--surface)",
              color: "var(--text)",
              fontFamily: "var(--font-mono)",
              fontSize: "0.875rem"
            }}
          />
        </label>

        {error && (
          <div style={{ fontSize: "0.8125rem", color: "var(--danger, var(--hex-b84c2a))" }}>
            {error}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", marginTop: "var(--space-2)" }}>
          <Button type="button" variant="secondary" data-testid="change_location.cancel_btn" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            data-testid="change_location.confirm_btn"
            className="ui-pulse-confirm"
            disabled={busy}
          >
            {busy ? "Switching..." : "Switch Save Location"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
