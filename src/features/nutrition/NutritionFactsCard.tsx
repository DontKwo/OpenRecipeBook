import { useState, type FC, type ReactElement } from "react";
import { getNutritionStatus, resolveEstimatedNutrition, type ResolvedRecipeNutrition } from "../../domain/export/cookbookNutrition";
import type { RecipeNutritionEstimate } from "../../domain/nutrition/nutritionCalculator";
import styles from "./NutritionFactsCard.module.css";

export interface NutritionFactsCardProps {
  estimate: RecipeNutritionEstimate;
  supplied: ResolvedRecipeNutrition | null;
}

export const NutritionFactsCard: FC<NutritionFactsCardProps> = ({ estimate, supplied }): ReactElement => {
  const [viewMode, setViewMode] = useState<"serving" | "batch">("serving");
  const [showBreakdown, setShowBreakdown] = useState(false);
  const isBatch = !supplied && viewMode === "batch";
  const nutrition = supplied ?? resolveEstimatedNutrition(isBatch ? { ...estimate, perServing: estimate.totalBatch } : estimate);
  const count = estimate.servings + (estimate.servings === 1 ? " serving" : " servings");
  const status = nutrition && isBatch
    ? (estimate.coveragePercent === 100 ? "Estimated batch total using all ingredients" : "Partial batch estimate")
    : (nutrition ? getNutritionStatus(nutrition) : "Nutrition unavailable. Add measured amounts for recognized ingredients.");
  const calories = nutrition?.entries.find(({ label }): boolean => label === "Calories");

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <div>
          <strong>{isBatch ? "Entire batch" : nutrition?.servingSize ?? estimate.servingSize}</strong>
          <div className={styles.muted}>{count} per batch</div>
        </div>
        {!supplied && nutrition && (
          <div className={styles.toggle} role="group" aria-label="Nutrition amount">
            <button type="button" data-testid="nutrition.per_serving_btn" aria-pressed={!isBatch} onClick={(): void => setViewMode("serving")}>Per serving</button>
            <button type="button" data-testid="nutrition.entire_batch_btn" aria-pressed={isBatch} onClick={(): void => setViewMode("batch")}>Entire batch</button>
          </div>
        )}
      </div>
      <p className={styles.muted}>{status}</p>
      {calories && <div className={styles.calories}><span>Calories</span><strong>{calories.value}</strong></div>}
      {nutrition && (
        <dl className={styles.nutrients}>
          {nutrition.entries.filter(({ label }): boolean => label !== "Calories").map(({ label, value }): ReactElement => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      )}
      {nutrition?.assumptions && <p className={styles.muted}>{nutrition.assumptions}</p>}
      {!supplied && estimate.totalIngredientsCount > 0 && (
        <>
          <button type="button" className={styles.detailsToggle} data-testid="nutrition.toggle_details_btn" aria-expanded={showBreakdown}
            onClick={(): void => setShowBreakdown((previous): boolean => !previous)}>
            {showBreakdown ? "Hide ingredient details" : "Show ingredient details"} ({estimate.matchedCount}/{estimate.totalIngredientsCount} accounted for)
          </button>
          {showBreakdown && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr><th scope="col">Ingredient</th><th scope="col">Batch weight</th><th scope="col">Calories</th></tr></thead>
                <tbody>
                  {estimate.items.map((item, index): ReactElement => (
                    <tr key={item.ingredientRaw + index}>
                      <th scope="row">{item.ingredientRaw}</th>
                      <td>{item.matched ? item.weightGrams + " g" : "Unavailable"}</td>
                      <td>{item.matched ? item.nutrients.calories : "Unavailable"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};
