import type { ChangeEvent, FC, ReactElement } from "react";
import type { CookLogEntry, DirectionGroup, Recipe, Step, StepTimer } from "../../domain/recipe/types";
import type { RecipeNutritionEstimate } from "../../domain/nutrition/nutritionCalculator";
import { resolveSuppliedNutrition } from "../../domain/export/cookbookNutrition";
import { CheckIcon, ClockIcon, StarIcon } from "../../ui/icons";
import { Button } from "../../ui/Button";
import { RichText } from "../../ui/RichText";
import { NutritionFactsCard } from "../nutrition/NutritionFactsCard";
import styles from "./RecipeView.module.css";

interface RecipeDirectionsColumnProps {
  directionGroups: DirectionGroup[];
}

export const RecipeDirectionsColumn: FC<RecipeDirectionsColumnProps> = ({ directionGroups }): ReactElement => (
  <section className={styles.directionsPanel} id="recipe-directions" tabIndex={-1} aria-labelledby="recipe-directions-heading">
    <h2 className={styles.sectionTitle} id="recipe-directions-heading">Directions</h2>
    {directionGroups.every((group: DirectionGroup): boolean => group.steps.length === 0) && (
      <p className={styles.emptyText}>No directions have been added.</p>
    )}
    {directionGroups.map((group: DirectionGroup, gIdx: number): ReactElement => (
      <div key={gIdx} style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        {group.heading && (
          <h4 style={{ fontSize: "0.9375rem", fontWeight: 700, color: "var(--accent)", margin: "var(--space-2) 0 0 0" }}>
            {group.heading}
          </h4>
        )}
        {group.steps.map((step: Step, sIdx: number): ReactElement => (
          <div
            key={step.id || `step-${gIdx}-${sIdx}`}
            style={{
              display: "flex",
              gap: "var(--space-3)",
              paddingBottom: "var(--space-3)",
              borderBottom: "var(--px-1) solid var(--border)"
            }}
          >
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: "var(--radius-full)",
                backgroundColor: "var(--surface-alt)",
                color: "var(--accent)",
                fontWeight: 700,
                fontSize: "0.875rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0
              }}
            >
              {sIdx + 1}
            </span>
            <div style={{ flex: 1 }}>
              <RichText text={step.text} />
              {step.note && (
                <div
                  style={{
                    marginTop: 6,
                    padding: "var(--px-6) var(--px-10)",
                    backgroundColor: "var(--surface-alt)",
                    borderRadius: "var(--radius-sm)",
                    fontSize: "0.875rem",
                    color: "var(--muted)"
                  }}
                >
                  <RichText text={step.note} />
                </div>
              )}
              {step.timers && step.timers.length > 0 && (
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  {step.timers.map((t: StepTimer, tIdx: number): ReactElement => (
                    <span
                      key={tIdx}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "var(--px-3) var(--px-8)",
                        borderRadius: "var(--radius-full)",
                        backgroundColor: "var(--surface-alt)",
                        border: "var(--px-1) solid var(--border)",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "var(--accent)"
                      }}
                    >
                      <ClockIcon width={12} height={12} />
                      {t.label}: {Math.round(t.seconds / 60)}m
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    ))}
  </section>
);

interface RecipeBottomSectionsProps {
  recipe: Recipe;
  newNoteInput: string;
  onChangeNewNoteInput: (v: string) => void;
  onAddInlineNote: () => void;
  onOpenLogModal: () => void;
  nutritionCollapsed: boolean;
  onToggleNutritionCollapse: () => void;
  nutritionEstimate: RecipeNutritionEstimate | null;
}

export const RecipeBottomSections: FC<RecipeBottomSectionsProps> = ({
  recipe,
  newNoteInput,
  onChangeNewNoteInput,
  onAddInlineNote,
  onOpenLogModal,
  nutritionCollapsed,
  onToggleNutritionCollapse,
  nutritionEstimate
}): ReactElement => (
  <div className={styles.fullWidthBottom}>
    <section className={styles.cardSection}>
      <h3 className={styles.sectionTitle}>Cook&apos;s Notes</h3>
      {recipe.notes ? (
        <RichText text={recipe.notes} />
      ) : (
        <p style={{ color: "var(--muted)", fontStyle: "italic", margin: "0 0 var(--space-3) 0" }}>No notes added yet.</p>
      )}
      <div className={styles.noteForm}>
        <input
          type="text"
          data-testid="recipe_view.new_note_input"
          aria-label="Add a private kitchen note"
          placeholder="Add a private kitchen note..."
          value={newNoteInput}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeNewNoteInput(e.target.value)}
          onKeyDown={(e): void => {
            if (e.key === "Enter") {
              e.preventDefault();
              onAddInlineNote();
            }
          }}
          style={{
            flex: 1,
            padding: "var(--px-8) var(--px-12)",
            borderRadius: "var(--radius-md)",
            border: "var(--px-1) solid var(--border)",
            background: "var(--surface-alt)",
            color: "var(--text)",
            fontSize: "0.875rem"
          }}
        />
        <Button type="button" variant="primary" size="sm" data-testid="recipe_view.add_note_btn" onClick={onAddInlineNote} disabled={!newNoteInput.trim()}>
          Add Note
        </Button>
      </div>
    </section>

    <section className={styles.cardSection}>
      <div className={styles.sectionTitle}>
        <h3>Cooking history</h3>
        <Button type="button" variant="secondary" size="sm" data-testid="recipe_view.log_cook_btn" icon={<CheckIcon width={14} height={14} />} onClick={onOpenLogModal}>
          I made this
        </Button>
      </div>
      {recipe.cookLog && recipe.cookLog.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {recipe.cookLog.map((log: CookLogEntry): ReactElement => (
            <div
              key={log.id}
              style={{
                padding: "var(--px-8) var(--px-12)",
                background: "var(--surface-alt)",
                borderRadius: "var(--radius-md)",
                border: "var(--px-1) solid var(--border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.875rem" }}>
                  {new Date(log.date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                </div>
                {log.note && <div style={{ fontSize: "0.8125rem", color: "var(--muted)", marginTop: 2 }}>{log.note}</div>}
              </div>
              {log.rating !== undefined && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 2, color: "var(--accent)", fontSize: "0.8125rem" }}>
                  <StarIcon width={13} height={13} fill="currentColor" /> {log.rating}/5
                </span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p style={{ color: "var(--muted)", fontStyle: "italic", margin: 0 }}>
          You haven&apos;t logged cooking this dish yet. Tap &ldquo;I made this&rdquo; above!
        </p>
      )}
    </section>

    {nutritionEstimate && (
      <section className={styles.cardSection} id="recipe-nutrition" tabIndex={-1} aria-labelledby="recipe-nutrition-heading">
        <div className={styles.sectionTitle}>
          <h2 id="recipe-nutrition-heading">Nutrition facts</h2>
          <Button type="button" variant="ghost" size="sm" data-testid="recipe_view.toggle_nutrition_btn"
            onClick={onToggleNutritionCollapse} aria-expanded={!nutritionCollapsed} aria-controls="recipe-nutrition-content">
            {nutritionCollapsed ? "Show facts" : "Hide facts"}
          </Button>
        </div>
        <div id="recipe-nutrition-content" hidden={nutritionCollapsed}>
          <NutritionFactsCard estimate={nutritionEstimate} supplied={resolveSuppliedNutrition(recipe)} />
        </div>
      </section>
    )}
  </div>
);
