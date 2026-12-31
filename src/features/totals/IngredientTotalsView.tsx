import { useState, useMemo, type FC, type ReactElement, type FormEvent } from "react";
import type { Recipe, Combo, Collection, DictionaryIngredient } from "../../domain/recipe/types";
import { computeIngredientTotals, type TotalsSelectionItem } from "../../domain/ingredients/totals";
import { parseIngredient } from "../../domain/scaling/parseIngredient";
import { BUILT_IN_INGREDIENTS } from "../../data/defaultIngredients";
import { QuickUnitConverterModal } from "../recipe-view/QuickUnitConverterModal";
import { ConvertIcon, XIcon, PlusIcon, MinusIcon, ShoppingCartIcon, FolderIcon } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { RecipePicker } from "../../ui/RecipePicker";
import { Dialog } from "../../ui/Dialog";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { useToast } from "../../ui/Toast";
import styles from "./IngredientTotalsView.module.css";

interface ActiveConversionTarget {
  value: number;
  unit: string;
  ingredient: string;
}

export interface IngredientTotalsViewProps {
  recipes: Recipe[];
  collections?: Collection[];
  combos?: Combo[];
  userIngredients?: DictionaryIngredient[];
  onOpenUserIngredients?: () => void;
  onSaveCombo?: (combo: Combo) => void;
  onDeleteCombo?: (comboId: string) => void;
  onAddTotalsToShoppingList?: (
    totals: { text: string; aisle: string; quantity?: number; unit?: string }[]
  ) => void;
}

export const IngredientTotalsView: FC<IngredientTotalsViewProps> = ({
  recipes,
  collections = [],
  combos = [],
  userIngredients = [],
  onOpenUserIngredients,
  onSaveCombo,
  onDeleteCombo,
  onAddTotalsToShoppingList
}): ReactElement => {
  const { showToast } = useToast();

  const [selectedMultipliers, setSelectedMultipliers] = useState<Record<string, number>>({});
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});
  const [newComboName, setNewComboName] = useState<string>("");
  const [showSaveComboModal, setShowSaveComboModal] = useState<boolean>(false);
  const [showFolderModal, setShowFolderModal] = useState<boolean>(false);
  const [comboToDelete, setComboToDelete] = useState<Combo | null>(null);
  const [activeConverter, setActiveConverter] = useState<ActiveConversionTarget | null>(null);
  const [showPicker, setShowPicker] = useState<boolean>(false);

  const toggleSelectRecipe = (id: string): void => {
    setSelectedMultipliers((prev: Record<string, number>): Record<string, number> => {
      const next = { ...prev };
      if (next[id]) {
        delete next[id];
      } else {
        next[id] = 1;
      }
      return next;
    });
  };

  const updateMultiplier = (id: string, multiplier: number): void => {
    setSelectedMultipliers((prev: Record<string, number>): Record<string, number> => ({
      ...prev,
      [id]: Math.max(0.25, Math.round(multiplier * 100) / 100)
    }));
  };

  const handleSelectRecipeFromPicker = (recipe: Recipe): void => {
    setSelectedMultipliers((prev: Record<string, number>): Record<string, number> => {
      if (prev[recipe.id]) {
        return prev;
      }
      return {
        ...prev,
        [recipe.id]: 1
      };
    });
    setShowPicker(false);
  };

  const handleAddFolder = (collectionId: string): void => {
    const folderRecs = recipes.filter((r) => r.collectionIds?.includes(collectionId));
    if (folderRecs.length === 0) {
      showToast("This folder has no recipes");
      return;
    }
    let addedCount = 0;
    setSelectedMultipliers((prev) => {
      const next = { ...prev };
      for (const r of folderRecs) {
        if (!next[r.id]) {
          next[r.id] = 1;
          addedCount++;
        }
      }
      return next;
    });
    setShowFolderModal(false);
    const folder = collections.find((c) => c.id === collectionId);
    showToast(`Added ${addedCount} recipes from "${folder?.name || "Folder"}"`);
  };

  const handleAddToShoppingList = (): void => {
    if (totalsResult.items.length === 0 || !onAddTotalsToShoppingList) return;
    const items = totalsResult.items.map((item) => ({
      text: `${item.totalDisplay} ${item.displayName}`,
      aisle: item.aisle || "Other",
      quantity: undefined,
      unit: undefined
    }));
    onAddTotalsToShoppingList(items);
  };

  const selectionItems: TotalsSelectionItem[] = useMemo(() => {
    const list: TotalsSelectionItem[] = [];
    for (const recipe of recipes) {
      const mult = selectedMultipliers[recipe.id];
      if (mult) {
        list.push({ recipe, multiplier: mult });
      }
    }
    return list;
  }, [recipes, selectedMultipliers]);

  const mergedDictionary = useMemo((): DictionaryIngredient[] => {
    return [...userIngredients, ...BUILT_IN_INGREDIENTS];
  }, [userIngredients]);

  const totalsResult = useMemo(() => {
    return computeIngredientTotals(selectionItems, mergedDictionary);
  }, [selectionItems, mergedDictionary]);

  const toggleTrace = (key: string): void => {
    setExpandedTraces((prev: Record<string, boolean>): Record<string, boolean> => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handleApplyCombo = (combo: Combo): void => {
    const nextMap: Record<string, number> = {};
    for (const entry of combo.entries) {
      nextMap[entry.recipeId] = entry.multiplier;
    }
    setSelectedMultipliers(nextMap);
    showToast(`Loaded combo "${combo.name}"`);
  };

  const handleSaveCombo = (e: FormEvent): void => {
    e.preventDefault();
    if (!newComboName.trim() || !onSaveCombo) return;

    const entries = Object.entries(selectedMultipliers).map(([recipeId, multiplier]) => ({
      recipeId,
      multiplier
    }));

    const combo: Combo = {
      id: `combo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: newComboName.trim(),
      entries,
      createdAt: new Date().toISOString()
    };

    onSaveCombo(combo);
    setNewComboName("");
    setShowSaveComboModal(false);
    showToast(`Saved combo "${combo.name}"`);
  };

  return (
    <div className={styles.container}>
      {/* Header */}
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>Ingredient Totals</h1>
          <p style={{ margin: "var(--px-4) 0 0 0", color: "var(--muted)", fontSize: "0.9375rem" }}>
            Combine ingredients from several recipes for prep or shopping.
          </p>
        </div>

        {selectionItems.length > 0 && onSaveCombo && (
          <Button type="button" variant="secondary" data-testid="totals.save_combo_btn" onClick={(): void => setShowSaveComboModal(true)}>
            Save as Combo
          </Button>
        )}
      </div>

      {/* Saved Combos Tray */}
      {combos.length > 0 && (
        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Saved Combinations</h2>
          </div>
          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
            {combos.map((combo) => (
              <div
                key={combo.id}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "var(--px-6)",
                  background: "var(--surface-alt)",
                  padding: "var(--px-4) var(--px-10)",
                  borderRadius: "var(--radius-full)",
                  border: "var(--px-1) solid var(--border)"
                }}
              >
                <Button type="button" variant="ghost" size="sm" data-testid="totals.apply_combo_btn" onClick={(): void => handleApplyCombo(combo)}>
                  {combo.name} ({combo.entries.length})
                </Button>
                {onDeleteCombo && (
                  <IconButton
                    icon={<XIcon width={14} height={14} />}
                    aria-label={`Delete combination ${combo.name}`}
                    size="sm"
                    onClick={(): void => setComboToDelete(combo)}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Selection Section */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>
            Selected Recipes ({selectionItems.length})
          </h2>
          <div className={styles.selectionActions}>
            <Button type="button" variant="primary" size="sm" data-testid="totals.add_recipe_btn"
              aria-expanded={showPicker} aria-controls="totals-recipe-picker"
              icon={<PlusIcon width={14} height={14} />} onClick={(): void => setShowPicker(!showPicker)}>
              Add Recipe
            </Button>
            {selectionItems.length > 0 && (
              <Button type="button" variant="ghost" size="sm" data-testid="totals.clear_all_btn" onClick={(): void => setSelectedMultipliers({})}>
                Clear All
              </Button>
            )}
            <Button type="button" variant="secondary" size="sm" icon={<FolderIcon width={14} height={14} />} data-testid="totals.add_folder_btn" onClick={(): void => setShowFolderModal(true)}>
              Add Folder
            </Button>
            {onOpenUserIngredients && (
              <Button type="button" variant="secondary" size="sm" data-testid="totals.custom_ingredients_btn" onClick={onOpenUserIngredients}>
                Custom Ingredients
              </Button>
            )}
          </div>
        </div>

        {/* Recipe Picker Combobox */}
        {showPicker && (
          <div className={styles.pickerBox} id="totals-recipe-picker">
            <RecipePicker
              recipes={recipes}
              onSelectRecipe={handleSelectRecipeFromPicker}
              placeholder="Search recipe by name or course to add..."
              onCancel={(): void => setShowPicker(false)}
              autoFocus
            />
          </div>
        )}

        {/* Selected Recipes Active Tray */}
        {selectionItems.length > 0 ? (
          <div className={styles.activeTray}>
            {selectionItems.map(({ recipe, multiplier }) => (
              <div key={recipe.id} className={styles.recipeCard}>
                <span className={styles.recipeTitle} title={recipe.title}>
                  {recipe.title}
                </span>

                <div className={styles.stepper}>
                  <IconButton
                    icon={<MinusIcon width={14} height={14} />}
                    aria-label={`Decrease multiplier for ${recipe.title}`}
                    size="sm"
                    variant="secondary"
                    onClick={(): void => updateMultiplier(recipe.id, multiplier - 0.5)}
                  />
                  <span className={styles.stepperValue}>
                    {multiplier}&times;
                  </span>
                  <IconButton
                    icon={<PlusIcon width={14} height={14} />}
                    aria-label={`Increase multiplier for ${recipe.title}`}
                    size="sm"
                    variant="secondary"
                    onClick={(): void => updateMultiplier(recipe.id, multiplier + 0.5)}
                  />
                  <IconButton
                    icon={<XIcon width={14} height={14} />}
                    aria-label={`Remove ${recipe.title} from totals`}
                    size="sm"
                    variant="ghost"
                    onClick={(): void => toggleSelectRecipe(recipe.id)}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}>
            No recipes selected yet. Click "Add Recipe" above to search and pick recipes to aggregate.
          </div>
        )}
      </div>

      {/* Aggregate Totals Output */}
      {selectionItems.length > 0 && (
        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>
              Combined Ingredients ({totalsResult.items.length})
            </h2>
            {onAddTotalsToShoppingList && (
              <Button type="button" variant="primary" size="sm" icon={<ShoppingCartIcon width={15} height={15} />} data-testid="totals.add_to_shopping_btn" onClick={handleAddToShoppingList}>
                Add Totals to Shopping List ({totalsResult.items.length})
              </Button>
            )}
          </div>

          <div className={styles.totalsGrid}>
            {totalsResult.items.map((item, index) => {
              const traceKey = `${item.displayName}-${index}`;
              const isTraceOpen = !!expandedTraces[traceKey];

              return (
                <div key={traceKey} className={styles.ingredientCard}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--px-8)" }}>
                    <div>
                      <div className={styles.ingredientAmount}>{item.totalDisplay}</div>
                      <div className={styles.ingredientName}>{item.displayName}</div>
                    </div>
                    <Button type="button" variant="ghost" size="sm" data-testid="totals.convert_btn" onClick={(): void => {
                        const parsedTotal = parseIngredient(item.totalDisplay.replace("≈", "").trim(), `total-${index}`);
                        const qty = parsedTotal.ingredient.quantity;
                        const totalNumeric = qty ? (qty.kind === "single" ? qty.value : qty.max) : 1;
                        setActiveConverter({
                          value: totalNumeric,
                          unit: parsedTotal.ingredient.unit || (item.unitFamily === "weight" ? "g" : "cup"),
                          ingredient: item.displayName || parsedTotal.ingredient.name || "ingredient"
                        });
                      }}>
                      <ConvertIcon width={12} height={12} /> Convert
                    </Button>
                  </div>

                  <div className={styles.ingredientSources}>
                    Aisle: {item.aisle} · {item.traces.length} {item.traces.length === 1 ? "recipe" : "recipes"}
                  </div>

                  {/* Trace Breakdown Toggle */}
                  <div style={{ marginTop: "var(--px-4)" }}>
                    <Button type="button" variant="ghost" size="sm" data-testid="totals.toggle_trace_btn" onClick={(): void => toggleTrace(traceKey)} style={{ padding: 0, fontSize: "0.75rem", textDecoration: "underline" }}>
                      {isTraceOpen ? "Hide Breakdown" : "View Breakdown"}
                    </Button>

                    {isTraceOpen && (
                      <ul style={{ margin: "var(--px-4) 0 0 0", paddingLeft: "var(--px-16)", fontSize: "0.8125rem", color: "var(--muted)" }}>
                        {item.traces.map((trace, traceIndex) => (
                          <li key={traceIndex}>
                            <strong>{trace.recipeTitle}</strong>: {trace.scaledQuantityText}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Also Needed */}
          {totalsResult.alsoNeeded.length > 0 && (
            <div style={{ marginTop: "var(--space-4)", paddingTop: "var(--space-3)", borderTop: "var(--px-1) solid var(--border)" }}>
              <h3 style={{ fontSize: "0.875rem", color: "var(--muted)", margin: "0 0 var(--px-8) 0" }}>
                Also Needed (Unscaled items)
              </h3>
              <ul style={{ margin: 0, paddingLeft: "var(--px-20)", color: "var(--text)", fontSize: "0.875rem" }}>
                {totalsResult.alsoNeeded.map((item, index) => (
                  <li key={index}>
                    {item.name}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Save Combo Dialog */}
      <Dialog
        isOpen={showSaveComboModal}
        title="Save Current Recipe Combo"
        onClose={(): void => setShowSaveComboModal(false)}
        maxWidth={400}
      >
        <form onSubmit={handleSaveCombo} style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--muted)" }}>
            Save this set of {selectionItems.length} recipes and multipliers for one-click re-use.
          </p>
          <input
            type="text"
            autoFocus
            required
            data-testid="totals.combo_name_input"
            value={newComboName}
            onChange={(e): void => setNewComboName(e.target.value)}
            placeholder="e.g. Sunday Meal Prep, Taco Night..."
            style={{
              padding: "var(--px-8) var(--px-12)",
              borderRadius: "var(--radius-sm)",
              border: "var(--px-1) solid var(--border)",
              background: "var(--surface)",
              color: "var(--text)"
            }}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--px-8)" }}>
            <Button type="button" variant="secondary" data-testid="totals.combo_cancel_btn" onClick={(): void => setShowSaveComboModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" data-testid="totals.combo_save_btn" className="ui-pulse-confirm" disabled={!newComboName.trim()}>
              Save Combo
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Add Folder Modal */}
      {showFolderModal && (
        <Dialog
          isOpen={true}
          onClose={(): void => setShowFolderModal(false)}
          title="Add Folder to Totals"
        >
          <p style={{ color: "var(--muted)", margin: "0 0 var(--px-12) 0", fontSize: "0.875rem" }}>
            Select a folder to aggregate all its recipes without duplicate additions.
          </p>
          <div className="ui-rubber-scroll" data-overscroll="contain" style={{ overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: "var(--px-8)", maxHeight: "var(--px-320)", padding: "var(--px-4)" }}>
            {collections.length === 0 ? (
              <p style={{ color: "var(--muted)", textAlign: "center", margin: "var(--px-16) 0" }}>No folders created yet.</p>
            ) : (
              collections.map((col) => {
                const count = recipes.filter((r) => r.collectionIds?.includes(col.id)).length;
                return (
                  <button
                    key={col.id}
                    type="button"
                    data-testid="totals.folder_row_btn"
                    onClick={(): void => handleAddFolder(col.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "var(--px-10) var(--px-14)",
                      borderRadius: "var(--radius-md)",
                      border: "var(--px-1) solid var(--border)",
                      background: "var(--surface-alt)",
                      cursor: "pointer",
                      textAlign: "left"
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "var(--px-10)" }}>
                      <FolderIcon width={18} height={18} style={{ color: "var(--accent)" }} />
                      <div>
                        <div style={{ fontWeight: 600, color: "var(--text)" }}>{col.name}</div>
                        <div style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>{count} recipes</div>
                      </div>
                    </div>
                    <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--accent)" }}>Add &rarr;</span>
                  </button>
                );
              })
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "var(--px-16)" }}>
            <Button type="button" variant="ghost" data-testid="totals.folder_cancel_btn" onClick={(): void => setShowFolderModal(false)}>
              Cancel
            </Button>
          </div>
        </Dialog>
      )}

      {/* Delete Combo Confirm */}
      <ConfirmDialog
        isOpen={Boolean(comboToDelete)}
        title={`Delete combo "${comboToDelete?.name}"?`}
        message="Are you sure you want to delete this saved recipe combination?"
        confirmLabel="Delete"
        isDanger={true}
        onConfirm={(): void => {
          if (comboToDelete && onDeleteCombo) {
            onDeleteCombo(comboToDelete.id);
            showToast(`Deleted combo "${comboToDelete.name}"`);
            setComboToDelete(null);
          }
        }}
        onCancel={(): void => setComboToDelete(null)}
      />

      {/* Quick Unit Converter Modal */}
      {activeConverter && (
        <QuickUnitConverterModal
          initialIngredient={activeConverter.ingredient}
          initialValue={activeConverter.value}
          initialUnit={activeConverter.unit}
          onClose={(): void => setActiveConverter(null)}
        />
      )}
    </div>
  );
};
