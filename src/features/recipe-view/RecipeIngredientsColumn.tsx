import type { ChangeEvent, FC, ReactElement } from "react";
import type { DictionaryIngredient, Ingredient, IngredientGroup, Recipe } from "../../domain/recipe/types";
import { convertIngredientSystem } from "../../domain/scaling/scaler";
import { parseIngredient } from "../../domain/scaling/parseIngredient";
import { getSubstitutionsForIngredient } from "../../domain/ingredients/substitutions";
import { ConvertIcon } from "../../ui/icons";
import { Button } from "../../ui/Button";
import styles from "./RecipeView.module.css";

interface RecipeIngredientsColumnProps {
  recipe: Recipe;
  ingredientGroups: IngredientGroup[];
  unitSystem: "US" | "Metric";
  combinedDictionary: DictionaryIngredient[];
  ingredientsCollapsed: boolean;
  onToggleCollapse: () => void;
  checkedIngredients: Record<string, boolean>;
  onToggleChecked: (key: string) => void;
  inlineConvertedUnits: Record<string, { formatted: string; unit: string }>;
  openUnitSelectorKey: string | null;
  onSetOpenUnitSelectorKey: (key: string | null) => void;
  onApplyInlineUnitConvert: (key: string, line: string, targetUnit: string) => void;
  onRemoveInlineConvertedUnit: (key: string) => void;
  appliedSubstitutions: Record<string, string>;
  onApplySubstitution: (key: string, label: string) => void;
  openSubstitutionsKey: string | null;
  onSetOpenSubstitutionsKey: (key: string | null) => void;
  onRejectSubstitution: (key: string, raw: string, subName: string) => void;
  onRestoreSubstitutions: (key: string, raw: string) => void;
}

const TARGET_UNITS = ["g", "ml", "cup", "tbsp", "tsp", "oz", "lb", "kg", "l", "fl oz", "packet", "pinch"] as const;

export const RecipeIngredientsColumn: FC<RecipeIngredientsColumnProps> = ({
  recipe,
  ingredientGroups,
  unitSystem,
  ingredientsCollapsed,
  onToggleCollapse,
  checkedIngredients,
  onToggleChecked,
  inlineConvertedUnits,
  openUnitSelectorKey,
  onSetOpenUnitSelectorKey,
  onApplyInlineUnitConvert,
  onRemoveInlineConvertedUnit,
  appliedSubstitutions,
  onApplySubstitution,
  openSubstitutionsKey,
  onSetOpenSubstitutionsKey,
  onRejectSubstitution,
  onRestoreSubstitutions
}): ReactElement => (
  <section className={styles.ingredientsPanel} id="recipe-ingredients" tabIndex={-1} aria-label="Ingredients">
    <div className={styles.sectionTitle}>
      <span>Ingredients</span>
      <button
        type="button"
        className={styles.sectionToggleBtn}
        data-testid="recipe_view.toggle_ingredients_btn"
        onClick={onToggleCollapse}
        style={{ background: "none", border: "none", color: "var(--accent)", fontSize: "0.8125rem", fontWeight: 600, cursor: "pointer" }}
      >
        {ingredientsCollapsed ? "Show" : "Hide"}
      </button>
    </div>

    {!ingredientsCollapsed && (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        {ingredientGroups.map((group: IngredientGroup, gIdx: number): ReactElement => (
          <div key={gIdx} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {group.heading && (
              <h4 style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--muted)", margin: "var(--space-2) 0 var(--px-4) 0" }}>
                {group.heading}
              </h4>
            )}
            {group.items.map((ing: Ingredient, iIdx: number): ReactElement => {
              const ingKey = ing.id || `ing-${gIdx}-${iIdx}`;
              const baseLine =
                appliedSubstitutions[ingKey] ||
                (unitSystem === "Metric" ? convertIngredientSystem(ing.raw, "Metric") : ing.raw);
              const isChecked = Boolean(checkedIngredients[ingKey]);
              const parsed = parseIngredient(baseLine).ingredient;
              const canConvert = Boolean(parsed?.quantity && parsed.unit);
              const convertedResult = inlineConvertedUnits[ingKey];
              const rawSubs = getSubstitutionsForIngredient(ing.raw, {
                courses: recipe.courses,
                tags: recipe.tags,
                title: recipe.title
              });
              const disallowedMap = recipe.disallowedSubstitutions || {};
              const rejectedSubs = disallowedMap[ingKey] || disallowedMap[ing.raw.toLowerCase()] || [];
              const substitutions = rawSubs.filter((sub) => !rejectedSubs.includes(sub.substituteIngredient));

              return (
                <div key={ingKey} style={{ display: "flex", flexDirection: "column" }}>
                  <label
                    className={styles.ingredientCheckboxRow}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      padding: "var(--px-6) var(--px-8)",
                      borderRadius: "var(--radius-sm)",
                      background: isChecked ? "var(--surface-alt)" : "transparent",
                      cursor: "pointer",
                      fontSize: "0.9375rem"
                    }}
                  >
                    <input
                      type="checkbox"
                      data-testid="recipe_view.ingredient_checkbox"
                      checked={isChecked}
                      onChange={(): void => onToggleChecked(ingKey)}
                      style={{ marginTop: 3, width: 17, height: 17, accentColor: "var(--accent)" }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span
                        style={{
                          lineHeight: 1.45,
                          textDecoration: isChecked ? "line-through" : "none",
                          color: isChecked ? "var(--muted)" : "var(--text)"
                        }}
                      >
                        {baseLine}
                      </span>
                      {convertedResult && (
                        <span className={styles.inlineConvertedResult} style={{ marginLeft: "var(--px-8)" }}>
                          = {convertedResult.formatted} {convertedResult.unit}
                          <button
                            type="button"
                            data-testid="recipe_view.remove_unit_btn"
                            aria-label="Remove converted unit"
                            style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: "0 var(--px-2)" }}
                            onClick={(): void => onRemoveInlineConvertedUnit(ingKey)}
                          >
                            ×
                          </button>
                        </span>
                      )}
                    </div>
                  </label>

                  <div className={styles.inlineActionRow}>
                    {canConvert &&
                      (openUnitSelectorKey === ingKey ? (
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <select
                            data-testid="recipe_view.inline_unit_select"
                            className={styles.inlineUnitSelect}
                            aria-label="Select target unit"
                            defaultValue=""
                            onChange={(e: ChangeEvent<HTMLSelectElement>): void => {
                              if (e.target.value) onApplyInlineUnitConvert(ingKey, baseLine, e.target.value);
                            }}
                          >
                            <option value="" disabled>Convert to unit...</option>
                            {TARGET_UNITS.map((u: string): ReactElement => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            data-testid="recipe_view.inline_unit_cancel_btn"
                            className={styles.inlineConvertTrigger}
                            onClick={(): void => onSetOpenUnitSelectorKey(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid="recipe_view.inline_convert_btn"
                          className={styles.inlineConvertTrigger}
                          onClick={(): void => onSetOpenUnitSelectorKey(ingKey)}
                        >
                          <ConvertIcon width={12} height={12} /> Convert Unit
                        </button>
                      ))}

                    {(substitutions.length > 0 || rejectedSubs.length > 0) && (
                      <button
                        type="button"
                        data-testid="recipe_view.inline_sub_btn"
                        className={styles.inlineConvertTrigger}
                        onClick={(): void => onSetOpenSubstitutionsKey(openSubstitutionsKey === ingKey ? null : ingKey)}
                      >
                        {substitutions.length > 0
                          ? `${substitutions.length} Substitute${substitutions.length > 1 ? "s" : ""}`
                          : `${rejectedSubs.length} Disallowed`}
                      </button>
                    )}
                  </div>

                  {openSubstitutionsKey === ingKey && (substitutions.length > 0 || rejectedSubs.length > 0) && (
                    <div className={styles.subCard}>
                      <div style={{ fontWeight: 600, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span>Substitutions for: {ing.raw}</span>
                        <button
                          type="button"
                          data-testid="recipe_view.close_sub_btn"
                          aria-label="Close substitutions"
                          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)", fontSize: "0.875rem" }}
                          onClick={(): void => onSetOpenSubstitutionsKey(null)}
                        >
                          x
                        </button>
                      </div>

                      {substitutions.map((sub, sIdx: number): ReactElement => {
                        const badgeBg = sub.qualityGrade.startsWith("A")
                          ? "var(--hex-e8f5e9)"
                          : sub.qualityGrade.startsWith("B")
                            ? "var(--hex-fff3e0)"
                            : "var(--hex-ffebee)";
                        const badgeColor = sub.qualityGrade.startsWith("A")
                          ? "var(--hex-2e7d32)"
                          : sub.qualityGrade.startsWith("B")
                            ? "var(--hex-b26a00)"
                            : "var(--hex-c62828)";

                        return (
                          <div
                            key={sIdx}
                            style={{
                              padding: "var(--px-8)",
                              borderRadius: "var(--radius-sm)",
                              border: "var(--px-1) solid var(--border)",
                              background: "var(--surface)",
                              display: "flex",
                              flexDirection: "column",
                              gap: 4
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 4 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span className={styles.subGradeBadge} style={{ background: badgeBg, color: badgeColor }}>
                                  Grade {sub.qualityGrade}
                                </span>
                                <strong>{sub.substituteIngredient}</strong>
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  data-testid="recipe_view.use_sub_btn"
                                  onClick={(): void => {
                                    onApplySubstitution(ingKey, `${sub.substituteIngredient} (substitute for ${ing.raw})`);
                                    onSetOpenSubstitutionsKey(null);
                                  }}
                                >
                                  Use Sub
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  data-testid="recipe_view.disallow_sub_btn"
                                  onClick={(): void => onRejectSubstitution(ingKey, ing.raw, sub.substituteIngredient)}
                                >
                                  Disallow
                                </Button>
                              </div>
                            </div>
                            {sub.amountNote && (
                              <div style={{ fontWeight: 600, color: "var(--warning)", fontSize: "0.75rem" }}>{sub.amountNote}</div>
                            )}
                            <div style={{ fontSize: "0.75rem", color: "var(--text)" }}>
                              <strong>Why:</strong> {sub.why}
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                              <strong>When:</strong> {sub.when} | <strong>How:</strong> {sub.how}
                            </div>
                          </div>
                        );
                      })}

                      {rejectedSubs.length > 0 && (
                        <div
                          style={{
                            marginTop: 4,
                            padding: "var(--px-6) var(--px-8)",
                            borderRadius: "var(--radius-sm)",
                            border: "var(--px-1) dashed var(--border)",
                            background: "var(--surface-alt)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            fontSize: "0.75rem",
                            gap: 8
                          }}
                        >
                          <span>Disallowed for this recipe: <strong>{rejectedSubs.join(", ")}</strong></span>
                          <button
                            type="button"
                            data-testid="recipe_view.restore_sub_btn"
                            onClick={(): void => onRestoreSubstitutions(ingKey, ing.raw)}
                            style={{ background: "none", border: "none", color: "var(--accent)", cursor: "pointer", fontWeight: 600, fontSize: "0.75rem", textDecoration: "underline" }}
                          >
                            Restore
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    )}
  </section>
);
