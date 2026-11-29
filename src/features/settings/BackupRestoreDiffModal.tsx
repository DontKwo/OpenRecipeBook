import { useState, type FC, type ReactElement } from "react";
import type { BackupArchiveData } from "../../domain/export/ownFormat";
import {
  computeBackupDiff,
  createDefaultRestoreDecisions,
  planBackupRestoreExecution,
  type BackupDiffEntry,
  type BackupDiffSummary,
  type BackupRestoreExecutionPlan,
  type FieldDiff
} from "../../domain/backup/backupDiff";
import type { Recipe } from "../../domain/recipe/types";
import { Dialog } from "../../ui/Dialog";
import { Button } from "../../ui/Button";

export interface BackupRestoreDiffModalProps {
  currentRecipes: Recipe[];
  backupData: BackupArchiveData;
  archiveFilename: string;
  onApplyRestore: (plan: BackupRestoreExecutionPlan, backupData: BackupArchiveData) => Promise<void>;
  onCancel: () => void;
}

export const BackupRestoreDiffModal: FC<BackupRestoreDiffModalProps> = ({
  currentRecipes,
  backupData,
  archiveFilename,
  onApplyRestore,
  onCancel
}): ReactElement => {
  const [diff] = useState<BackupDiffSummary>(() => computeBackupDiff(currentRecipes, backupData));
  const [decisions, setDecisions] = useState(() => createDefaultRestoreDecisions(diff));
  const [allowDeleteMode, setAllowDeleteMode] = useState<boolean>(false);
  const [awaitingPermission, setAwaitingPermission] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);

  const toggleAddKey = (key: string): void => {
    setDecisions((prev) => {
      const next = new Set(prev.addKeys);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return { ...prev, addKeys: next };
    });
  };

  const setOverwriteDecision = (key: string, overwrite: boolean): void => {
    setDecisions((prev) => {
      const next = new Set(prev.overwriteKeys);
      if (overwrite) next.add(key);
      else next.delete(key);
      return { ...prev, overwriteKeys: next };
    });
  };

  const setAllOverwrites = (overwrite: boolean): void => {
    setDecisions((prev) => ({
      ...prev,
      overwriteKeys: overwrite
        ? new Set(diff.modified.map((entry: BackupDiffEntry): string => entry.key))
        : new Set<string>()
    }));
  };

  const toggleDeleteKey = (key: string): void => {
    setDecisions((prev) => {
      const next = new Set(prev.deleteLocalKeys);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return { ...prev, deleteLocalKeys: next };
    });
  };

  const handleToggleDeleteMode = (enabled: boolean): void => {
    setAllowDeleteMode(enabled);
    if (!enabled) {
      setDecisions((prev) => ({ ...prev, deleteLocalKeys: new Set<string>() }));
    }
  };

  const plan = planBackupRestoreExecution(diff, decisions);
  const needsExplicitPermission = plan.toOverwrite.length > 0 || plan.toDelete.length > 0;

  const executePlan = async (): Promise<void> => {
    setBusy(true);
    try {
      await onApplyRestore(plan, backupData);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestApply = (): void => {
    if (needsExplicitPermission) {
      setAwaitingPermission(true);
      return;
    }
    void executePlan();
  };

  return (
    <Dialog
      isOpen
      onClose={onCancel}
      title="Review Backup Differences (Git-Diff Restore)"
      maxWidth={720}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        <div style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>
          Archive: <code>{archiveFilename}</code>
        </div>

        {/* Summary Badges */}
        <div
          data-testid="restore-diff-summary"
          style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", fontSize: "0.8125rem", fontWeight: 700 }}
        >
          <span
            data-testid="restore-count-added"
            style={{ padding: "4px 10px", borderRadius: "var(--radius-full)", background: "rgba(46,125,50,0.14)", color: "#2e7d32" }}
          >
            +{diff.added.length} New
          </span>
          <span
            data-testid="restore-count-modified"
            style={{ padding: "4px 10px", borderRadius: "var(--radius-full)", background: "rgba(202,101,49,0.16)", color: "#b24d1e" }}
          >
            ~{diff.modified.length} Modified
          </span>
          <span
            data-testid="restore-count-unchanged"
            style={{ padding: "4px 10px", borderRadius: "var(--radius-full)", background: "var(--surface-alt)", color: "var(--muted)", border: "1px solid var(--border)" }}
          >
            ={diff.unchanged.length} Unchanged (skipped)
          </span>
          <span
            data-testid="restore-count-local"
            style={{ padding: "4px 10px", borderRadius: "var(--radius-full)", background: "var(--surface-alt)", color: "var(--text)", border: "1px solid var(--border)" }}
          >
            {diff.onlyLocal.length} Local Only
          </span>
        </div>

        {awaitingPermission ? (
          <div
            data-testid="restore-confirm-permission-panel"
            style={{
              padding: "var(--space-4)",
              borderRadius: "var(--radius-md)",
              border: "2px solid var(--accent)",
              background: "var(--surface-alt)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-3)"
            }}
          >
            <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>
              Confirm Permission for Destructive Changes
            </div>
            {plan.toOverwrite.length > 0 && (
              <div style={{ fontSize: "0.85rem" }}>
                <strong>Overwrite {plan.toOverwrite.length} existing recipe(s)</strong> (previous versions will be saved in history):
                <ul style={{ margin: "6px 0 0 18px", padding: 0 }}>
                  {plan.toOverwrite.map((item) => (
                    <li key={item.existing.id}>{item.existing.title}</li>
                  ))}
                </ul>
              </div>
            )}
            {plan.toDelete.length > 0 && (
              <div style={{ fontSize: "0.85rem", color: "var(--danger, #b84c2a)" }}>
                <strong>Delete {plan.toDelete.length} local-only recipe(s)</strong> missing from the backup:
                <ul style={{ margin: "6px 0 0 18px", padding: 0 }}>
                  {plan.toDelete.map((rec) => (
                    <li key={rec.id}>{rec.title}</li>
                  ))}
                </ul>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={(): void => setAwaitingPermission(false)}
              >
                Back to Diff Review
              </Button>
              <Button
                type="button"
                variant="primary"
                data-testid="restore-confirm-overwrite-btn"
                disabled={busy}
                onClick={(): void => {
                  void executePlan();
                }}
              >
                {busy ? "Applying..." : "Confirm & Apply Changes"}
              </Button>
            </div>
          </div>
        ) : (
          <div style={{ maxHeight: "420px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "var(--space-3)", paddingRight: 4 }}>
            {/* Added Recipes */}
            {diff.added.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontWeight: 700, fontSize: "0.8125rem", textTransform: "uppercase", color: "#2e7d32" }}>
                  + New Recipes in Backup ({diff.added.length})
                </div>
                {diff.added.map((entry) => {
                  const checked = decisions.addKeys.has(entry.key);
                  return (
                    <label
                      key={entry.key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "8px 10px",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--border)",
                        background: checked ? "rgba(46,125,50,0.06)" : "var(--surface)",
                        cursor: "pointer"
                      }}
                    >
                      <input
                        type="checkbox"
                        data-testid={`restore-add-checkbox-${entry.key}`}
                        checked={checked}
                        onChange={(): void => toggleAddKey(entry.key)}
                      />
                      <span style={{ fontWeight: 600, flex: 1 }}>+ {entry.title}</span>
                      <span style={{ fontSize: "0.75rem", color: "var(--muted)" }}>Add to library</span>
                    </label>
                  );
                })}
              </div>
            )}

            {/* Modified Recipes */}
            {diff.modified.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: "0.8125rem", textTransform: "uppercase", color: "#b24d1e" }}>
                    ~ Modified Recipes ({diff.modified.length})
                  </span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={(): void => setAllOverwrites(false)}
                    >
                      Keep All Current
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      data-testid="restore-overwrite-all-btn"
                      onClick={(): void => setAllOverwrites(true)}
                    >
                      Allow Overwrite All
                    </Button>
                  </div>
                </div>

                {diff.modified.map((entry) => {
                  const willOverwrite = decisions.overwriteKeys.has(entry.key);
                  return (
                    <div
                      key={entry.key}
                      data-testid={`restore-modified-card-${entry.key}`}
                      style={{
                        padding: "10px 12px",
                        borderRadius: "var(--radius-sm)",
                        border: `1px solid ${willOverwrite ? "var(--accent)" : "var(--border)"}`,
                        background: "var(--surface-alt)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                        <strong>~ {entry.title}</strong>
                        <div style={{ display: "flex", gap: 6 }}>
                          <Button
                            type="button"
                            size="sm"
                            variant={!willOverwrite ? "primary" : "secondary"}
                            data-testid={`restore-keep-btn-${entry.key}`}
                            onClick={(): void => setOverwriteDecision(entry.key, false)}
                          >
                            Keep Current (Skip)
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={willOverwrite ? "primary" : "secondary"}
                            data-testid={`restore-overwrite-btn-${entry.key}`}
                            onClick={(): void => setOverwriteDecision(entry.key, true)}
                          >
                            Overwrite with Backup
                          </Button>
                        </div>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: 4, fontFamily: "var(--font-mono)", fontSize: "0.75rem" }}>
                        {entry.diffs.map((d: FieldDiff) => (
                          <div key={d.field} style={{ padding: "4px 6px", background: "var(--surface)", borderRadius: 4 }}>
                            <div style={{ fontWeight: 700, fontFamily: "var(--font-sans)", marginBottom: 2 }}>{d.label}</div>
                            {d.removedLines.slice(0, 4).map((line: string, idx: number) => (
                              <div key={`r-${idx}`} style={{ color: "#b71c1c" }}>- {line}</div>
                            ))}
                            {d.addedLines.slice(0, 4).map((line: string, idx: number) => (
                              <div key={`a-${idx}`} style={{ color: "#1b5e20" }}>+ {line}</div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Unchanged Recipes */}
            {diff.unchanged.length > 0 && (
              <details style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                  = {diff.unchanged.length} identical recipe(s) skipped automatically
                </summary>
                <div style={{ marginTop: 6, paddingLeft: 12 }}>
                  {diff.unchanged.map((entry) => entry.title).join(", ")}
                </div>
              </details>
            )}

            {/* Local-Only Recipes & Explicit Delete Option */}
            {diff.onlyLocal.length > 0 && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--border)",
                  background: "var(--surface-alt)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8
                }}
              >
                <div style={{ fontSize: "0.8125rem", fontWeight: 700 }}>
                  Local-Only Recipes Not in Backup ({diff.onlyLocal.length})
                </div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.8125rem", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    data-testid="restore-enable-delete-toggle"
                    checked={allowDeleteMode}
                    onChange={(e): void => handleToggleDeleteMode(e.target.checked)}
                  />
                  Enable deleting selected local recipes not in backup (default: keep all)
                </label>

                {allowDeleteMode && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {diff.onlyLocal.map((entry) => (
                      <label
                        key={entry.key}
                        style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.8125rem", cursor: "pointer" }}
                      >
                        <input
                          type="checkbox"
                          data-testid={`restore-delete-checkbox-${entry.key}`}
                          checked={decisions.deleteLocalKeys.has(entry.key)}
                          onChange={(): void => toggleDeleteKey(entry.key)}
                        />
                        <span>Delete local recipe: <strong>{entry.title}</strong></span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Metadata Merge Option */}
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.8125rem", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={decisions.mergeMetadata}
                onChange={(e): void => setDecisions((prev) => ({ ...prev, mergeMetadata: e.target.checked }))}
              />
              Merge folders, meal plan entries, shopping lists, combos, and custom ingredients from backup
            </label>
          </div>
        )}

        {!awaitingPermission && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, borderTop: "1px solid var(--border)", paddingTop: "var(--space-3)" }}>
            <div style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>
              Plan: +{plan.toAdd.length} add, ~{plan.toOverwrite.length} overwrite, ={plan.toSkipCount} skip
              {plan.toDelete.length > 0 ? `, -${plan.toDelete.length} delete` : ""}
            </div>
            <div style={{ display: "flex", gap: "var(--space-2)" }}>
              <Button type="button" variant="secondary" data-testid="restore_diff.cancel_btn" onClick={onCancel} disabled={busy}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                data-testid="restore-apply-btn"
                disabled={busy}
                onClick={handleRequestApply}
              >
                Apply Restore
              </Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
};
