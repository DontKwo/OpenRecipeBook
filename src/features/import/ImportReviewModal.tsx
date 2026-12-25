import { useState, type FC, type ReactElement } from "react";
import type { Recipe } from "../../domain/recipe/types";
import { Dialog } from "../../ui/Dialog";
import { Button } from "../../ui/Button";

export interface ImportReviewModalProps {
  candidates: Recipe[];
  existingRecipes: Recipe[];
  onConfirmImport: (selected: Recipe[], duplicateAction: "skip" | "replace" | "keepBoth") => void;
  onCancel: () => void;
}

export const ImportReviewModal: FC<ImportReviewModalProps> = ({
  candidates,
  existingRecipes,
  onConfirmImport,
  onCancel
}): ReactElement => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(candidates.map((c: Recipe): string => c.id))
  );
  const [duplicateAction, setDuplicateAction] = useState<"skip" | "replace" | "keepBoth">("replace");

  const existingTitles = new Set(existingRecipes.map((r: Recipe): string => r.title.toLowerCase().trim()));

  const toggleSelect = (id: string): void => {
    setSelectedIds((prev: Set<string>): Set<string> => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleConfirm = (): void => {
    const toImport = candidates.filter((c: Recipe): boolean => selectedIds.has(c.id));
    onConfirmImport(toImport, duplicateAction);
  };

  return (
    <Dialog
      isOpen={true}
      title={`Review Imported Recipes (${candidates.length})`}
      onClose={onCancel}
      maxWidth={580}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.875rem" }}>
          Select the recipes you want to import into your cookbook.
        </p>

        {/* Recipe list */}
        <div className="ui-rubber-scroll" style={{ maxHeight: "var(--px-280)", overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: "var(--px-6)" }}>
          {candidates.map((candidate: Recipe) => {
            const isSelected = selectedIds.has(candidate.id);
            const isDuplicate = existingTitles.has(candidate.title.toLowerCase().trim());

            return (
              <div
                key={candidate.id}
                role="button"
                tabIndex={0}
                data-testid="import_review.candidate_row"
                onClick={(): void => toggleSelect(candidate.id)}
                onKeyDown={(e): void => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSelect(candidate.id);
                  }
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "var(--px-8) var(--px-12)",
                  background: isSelected ? "var(--surface-alt)" : "transparent",
                  border: "var(--px-1) solid var(--border)",
                  borderRadius: "var(--radius-sm)",
                  cursor: "pointer"
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                  <input
                    type="checkbox"
                    data-testid="import_review.candidate_checkbox"
                    checked={isSelected}
                    onChange={(): void => {}}
                    style={{ cursor: "pointer", accentColor: "var(--accent)" }}
                    aria-label={`Select ${candidate.title}`}
                  />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.9375rem" }}>{candidate.title}</div>
                    <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                      {candidate.ingredientGroups[0]?.items.length || 0} ingredients, {candidate.directionGroups[0]?.steps.length || 0} steps
                    </div>
                  </div>
                </div>

                {isDuplicate && (
                  <span
                    style={{
                      fontSize: "0.75rem",
                      background: "color-mix(in srgb, var(--hex-b84c2a) 15%, transparent)",
                      color: "var(--accent)",
                      padding: "var(--px-2) var(--px-8)",
                      borderRadius: "var(--radius-full)",
                      fontWeight: 600
                    }}
                  >
                    Already exists
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Duplicate Resolution Strategy */}
        <div
          style={{
            padding: "var(--space-3)",
            background: "var(--surface-alt)",
            borderRadius: "var(--radius-sm)",
            border: "var(--px-1) solid var(--border)"
          }}
        >
          <span style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, marginBottom: "var(--px-6)", color: "var(--muted)" }}>
            If recipe already exists:
          </span>
          <div style={{ display: "flex", gap: "var(--space-4)", fontSize: "0.875rem" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "var(--px-6)", cursor: "pointer" }}>
              <input
                type="radio"
                data-testid="import_review.dup_replace"
                name="dup"
                checked={duplicateAction === "replace"}
                onChange={(): void => setDuplicateAction("replace")}
              />
              Replace existing
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "var(--px-6)", cursor: "pointer" }}>
              <input
                type="radio"
                data-testid="import_review.dup_keep_both"
                name="dup"
                checked={duplicateAction === "keepBoth"}
                onChange={(): void => setDuplicateAction("keepBoth")}
              />
              Keep both
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "var(--px-6)", cursor: "pointer" }}>
              <input
                type="radio"
                data-testid="import_review.dup_skip"
                name="dup"
                checked={duplicateAction === "skip"}
                onChange={(): void => setDuplicateAction("skip")}
              />
              Skip
            </label>
          </div>
        </div>

        {/* Action buttons */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
          <Button
            type="button"
            variant="secondary"
            data-testid="import_review.cancel_btn"
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            data-testid="import_review.confirm_btn"
            disabled={selectedIds.size === 0}
            onClick={handleConfirm}
          >
            Import {selectedIds.size} Recipes
          </Button>
        </div>
      </div>
    </Dialog>
  );
};
