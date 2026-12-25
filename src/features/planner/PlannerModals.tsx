import type { ChangeEvent, CSSProperties, FC, FormEvent, ReactElement } from "react";
import type { MealPlanEntry, Recipe, SavedMenu } from "../../domain/recipe/types";
import { Button, IconButton } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { RecipePicker } from "../../ui/RecipePicker";
import { CopyIcon, PlusIcon, TrashIcon } from "../../ui/icons";

const FIELD_LABEL_STYLE: CSSProperties = {
  display: "block",
  fontSize: "0.8125rem",
  fontWeight: 600,
  color: "var(--muted)",
  marginBottom: 4
};

const FIELD_INPUT_STYLE: CSSProperties = {
  width: "100%",
  padding: "var(--px-8) var(--px-12)",
  borderRadius: "var(--radius-md)",
  border: "var(--px-1) solid var(--border)",
  background: "var(--surface)",
  color: "var(--text)",
  boxSizing: "border-box"
};

interface PlannerModalsProps {
  recipes: Recipe[];
  recipeMap: Map<string, Recipe>;
  slots: string[];
  defaultSlots: string[];
  onResetSlots: () => void;
  showAddModal: boolean;
  modalDate: string;
  onChangeModalDate: (d: string) => void;
  modalSlot: string;
  onChangeModalSlot: (s: string) => void;
  selectedRecipe: Recipe | null;
  onSelectRecipe: (r: Recipe | null) => void;
  customDishText: string;
  onChangeCustomDishText: (t: string) => void;
  modalMultiplier: number;
  onChangeModalMultiplier: (m: number) => void;
  onCloseAddModal: () => void;
  onSaveAddModal: () => void;
  activeMealEntry: MealPlanEntry | null;
  onCloseMealDetail: () => void;
  moveDate: string;
  onChangeMoveDate: (d: string) => void;
  moveSlot: string;
  onChangeMoveSlot: (s: string) => void;
  onDeleteMeal: (entry: MealPlanEntry) => void;
  onDuplicateMeal: () => void;
  onMoveMeal: () => void;
  showSlotsModal: boolean;
  onCloseSlotsModal: () => void;
  newSlotInput: string;
  onChangeNewSlotInput: (v: string) => void;
  onAddSlot: (e: FormEvent) => void;
  onRequestDeleteSlot: (slotName: string) => void;
  deletingSlotName: string | null;
  onConfirmDeleteSlot: () => void;
  onCancelDeleteSlot: () => void;
  showSaveWeekModal: boolean;
  onCloseSaveWeekModal: () => void;
  weekRangeLabel: string;
  currentWeekEntryCount: number;
  newMenuName: string;
  onChangeNewMenuName: (v: string) => void;
  onSaveWeekAsMenu: (e: FormEvent) => void;
  showMenusModal: boolean;
  onCloseMenusModal: () => void;
  savedMenus: SavedMenu[];
  onApplyMenu: (menu: SavedMenu) => void;
  onRequestDeleteMenu?: (menu: SavedMenu) => void;
  deletingMenu: SavedMenu | null;
  onConfirmDeleteMenu: () => void;
  onCancelDeleteMenu: () => void;
}

export const PlannerModals: FC<PlannerModalsProps> = (props): ReactElement => {
  const {
    recipes, recipeMap, slots, onResetSlots, showAddModal, modalDate, onChangeModalDate,
    modalSlot, onChangeModalSlot, selectedRecipe, onSelectRecipe, customDishText, onChangeCustomDishText,
    modalMultiplier, onChangeModalMultiplier, onCloseAddModal, onSaveAddModal, activeMealEntry, onCloseMealDetail,
    moveDate, onChangeMoveDate, moveSlot, onChangeMoveSlot, onDeleteMeal, onDuplicateMeal, onMoveMeal,
    showSlotsModal, onCloseSlotsModal, newSlotInput, onChangeNewSlotInput, onAddSlot, onRequestDeleteSlot,
    deletingSlotName, onConfirmDeleteSlot, onCancelDeleteSlot, showSaveWeekModal, onCloseSaveWeekModal,
    weekRangeLabel, currentWeekEntryCount, newMenuName, onChangeNewMenuName, onSaveWeekAsMenu,
    showMenusModal, onCloseMenusModal, savedMenus, onApplyMenu, onRequestDeleteMenu,
    deletingMenu, onConfirmDeleteMenu, onCancelDeleteMenu
  } = props;

  return (
    <>
      {showAddModal && (
        <Dialog
          isOpen
          title={`Add Meal - ${modalDate}`}
          onClose={onCloseAddModal}
          maxWidth={500}
          footer={
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, width: "100%" }}>
              <Button type="button" variant="secondary" data-testid="planner.add_cancel_btn" onClick={onCloseAddModal}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                data-testid="planner.add_confirm_btn"
                onClick={onSaveAddModal}
                disabled={!selectedRecipe && !customDishText.trim()}
              >
                Add to Plan
              </Button>
            </div>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div>
                <label style={FIELD_LABEL_STYLE}>Date</label>
                <input
                  type="date"
                  data-testid="planner.add_date_input"
                  aria-label="Meal date"
                  value={modalDate}
                  onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeModalDate(e.target.value)}
                  style={FIELD_INPUT_STYLE}
                />
              </div>
              <div>
                <label style={FIELD_LABEL_STYLE}>Meal Slot</label>
                <select
                  data-testid="planner.add_slot_select"
                  aria-label="Meal slot"
                  value={modalSlot}
                  onChange={(e: ChangeEvent<HTMLSelectElement>): void => onChangeModalSlot(e.target.value)}
                  style={FIELD_INPUT_STYLE}
                >
                  {slots.map((s: string): ReactElement => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label style={FIELD_LABEL_STYLE}>Recipe or Dish</label>
              {selectedRecipe ? (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "var(--px-8) var(--px-12)",
                    borderRadius: "var(--radius-md)",
                    background: "var(--surface-alt)",
                    border: "var(--px-1) solid var(--accent)"
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{selectedRecipe.title}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-testid="planner.add_change_recipe_btn"
                    onClick={(): void => onSelectRecipe(null)}
                  >
                    Change
                  </Button>
                </div>
              ) : (
                <RecipePicker
                  recipes={recipes}
                  placeholder="Search recipe or type custom meal..."
                  onSelectRecipe={(r: Recipe): void => {
                    onSelectRecipe(r);
                    onChangeCustomDishText("");
                  }}
                  onSelectCustomMeal={(title: string): void => {
                    onChangeCustomDishText(title);
                    onSelectRecipe(null);
                  }}
                />
              )}
            </div>

            {customDishText && !selectedRecipe && (
              <div>
                <label style={FIELD_LABEL_STYLE}>Custom Meal Name</label>
                <input
                  type="text"
                  data-testid="planner.custom_dish_input"
                  aria-label="Custom meal name"
                  value={customDishText}
                  onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeCustomDishText(e.target.value)}
                  style={FIELD_INPUT_STYLE}
                />
              </div>
            )}

            <div>
              <label style={FIELD_LABEL_STYLE}>Scale Multiplier</label>
              <input
                type="number"
                data-testid="planner.add_multiplier_input"
                aria-label="Meal scale multiplier"
                onWheel={(e): void => e.currentTarget.blur()}
                min="0.25"
                step="any"
                value={modalMultiplier}
                onChange={(e: ChangeEvent<HTMLInputElement>): void =>
                  onChangeModalMultiplier(parseFloat(e.target.value) || 1)
                }
                style={FIELD_INPUT_STYLE}
              />
            </div>
          </div>
        </Dialog>
      )}

      {activeMealEntry && (
        <Dialog
          isOpen
          title="Meal Options"
          onClose={onCloseMealDetail}
          maxWidth={440}
          footer={
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", gap: 8 }}>
              <Button
                type="button"
                variant="danger"
                data-testid="planner.meal_remove_btn"
                icon={<TrashIcon width={16} height={16} />}
                onClick={(): void => onDeleteMeal(activeMealEntry)}
              >
                Remove
              </Button>
              <div style={{ display: "flex", gap: 8 }}>
                <Button
                  type="button"
                  variant="secondary"
                  data-testid="planner.meal_duplicate_btn"
                  icon={<CopyIcon width={16} height={16} />}
                  onClick={onDuplicateMeal}
                >
                  Duplicate
                </Button>
                <Button type="button" variant="primary" data-testid="planner.meal_move_btn" onClick={onMoveMeal}>
                  Move
                </Button>
              </div>
            </div>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div style={{ fontWeight: 600, fontSize: "1rem" }}>
              {activeMealEntry.recipeId
                ? recipeMap.get(activeMealEntry.recipeId)?.title
                : activeMealEntry.freeText || "Custom Meal"}
            </div>
            <div>
              <label style={FIELD_LABEL_STYLE}>Target Date</label>
              <input
                type="date"
                data-testid="planner.move_date_input"
                aria-label="Target date"
                value={moveDate}
                onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeMoveDate(e.target.value)}
                style={FIELD_INPUT_STYLE}
              />
            </div>
            <div>
              <label style={FIELD_LABEL_STYLE}>Target Slot</label>
              <select
                data-testid="planner.move_slot_select"
                aria-label="Target meal slot"
                value={moveSlot}
                onChange={(e: ChangeEvent<HTMLSelectElement>): void => onChangeMoveSlot(e.target.value)}
                style={FIELD_INPUT_STYLE}
              >
                {slots.map((s: string): ReactElement => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
        </Dialog>
      )}

      {showSlotsModal && (
        <Dialog
          isOpen
          title="Meal Slots Configuration"
          onClose={onCloseSlotsModal}
          maxWidth={420}
          footer={
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
              <Button type="button" variant="ghost" data-testid="planner.slots_reset_btn" onClick={onResetSlots}>
                Reset Defaults
              </Button>
              <Button type="button" variant="secondary" data-testid="planner.slots_done_btn" onClick={onCloseSlotsModal}>
                Done
              </Button>
            </div>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <form onSubmit={onAddSlot} style={{ display: "flex", gap: 8 }}>
              <input
                type="text"
                data-testid="planner.new_slot_input"
                aria-label="New meal slot name"
                placeholder="New slot name..."
                value={newSlotInput}
                onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeNewSlotInput(e.target.value)}
                style={{ ...FIELD_INPUT_STYLE, flex: 1, width: "auto" }}
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                data-testid="planner.add_slot_submit_btn"
                className="ui-pulse-confirm"
                icon={<PlusIcon width={16} height={16} />}
                disabled={!newSlotInput.trim() || slots.includes(newSlotInput.trim())}
              >
                Add
              </Button>
            </form>
            <div className="ui-rubber-scroll" data-overscroll="contain" style={{ overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: 6, maxHeight: 220 }}>
              {slots.map((slotName: string): ReactElement => (
                <div
                  key={slotName}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "var(--px-8) var(--px-12)",
                    background: "var(--surface-alt)",
                    borderRadius: "var(--radius-md)",
                    border: "var(--px-1) solid var(--border)"
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{slotName}</span>
                  {slots.length > 1 && (
                    <IconButton
                      variant="ghost"
                      size="sm"
                      icon={<TrashIcon width={16} height={16} />}
                      aria-label={`Delete ${slotName} slot`}
                      onClick={(): void => onRequestDeleteSlot(slotName)}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </Dialog>
      )}

      {deletingSlotName && (
        <ConfirmDialog
          isOpen
          title="Delete Meal Slot"
          message={`Are you sure you want to delete slot "${deletingSlotName}"? Meals in this slot will remain in history.`}
          confirmLabel="Delete"
          isDanger
          onConfirm={onConfirmDeleteSlot}
          onCancel={onCancelDeleteSlot}
        />
      )}

      {showSaveWeekModal && (
        <Dialog isOpen title="Save Week Meal Plan" onClose={onCloseSaveWeekModal} maxWidth={480}>
          <form onSubmit={onSaveWeekAsMenu} style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <p style={{ fontSize: "0.875rem", color: "var(--muted)", margin: 0 }}>
              Save all <strong>{currentWeekEntryCount} meals</strong> from this week ({weekRangeLabel}) as a reusable meal plan template.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="planner.save_week_name_input" style={{ fontSize: "0.8125rem", fontWeight: 600 }}>
                Plan Name
              </label>
              <input
                id="planner.save_week_name_input"
                data-testid="planner.save_week_name_input"
                type="text"
                value={newMenuName}
                onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeNewMenuName(e.target.value)}
                placeholder="e.g. Week of Nov 18, Quick Weeknights..."
                autoFocus
                style={FIELD_INPUT_STYLE}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: "var(--space-2)" }}>
              <Button type="button" variant="ghost" data-testid="planner.save_week_cancel_btn" onClick={onCloseSaveWeekModal}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                data-testid="planner.save_week_submit_btn"
                className="ui-pulse-confirm"
                disabled={!newMenuName.trim() || currentWeekEntryCount === 0}
              >
                Save Meal Plan
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {showMenusModal && (
        <Dialog
          isOpen
          title="Saved Week Plans"
          onClose={onCloseMenusModal}
          maxWidth={500}
          footer={
            <div style={{ display: "flex", justifyContent: "flex-end", width: "100%" }}>
              <Button type="button" variant="secondary" data-testid="planner.menus_close_btn" onClick={onCloseMenusModal}>
                Close
              </Button>
            </div>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            {currentWeekEntryCount > 0 && (
              <form onSubmit={onSaveWeekAsMenu} style={{ display: "flex", gap: 8 }}>
                <input
                  type="text"
                  data-testid="planner.menus_save_name_input"
                  aria-label="Saved menu name"
                  placeholder="Save this week as menu..."
                  value={newMenuName}
                  onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeNewMenuName(e.target.value)}
                  style={{ ...FIELD_INPUT_STYLE, flex: 1, width: "auto" }}
                />
                <Button type="submit" variant="primary" size="sm" data-testid="planner.menus_save_btn" className="ui-pulse-confirm" disabled={!newMenuName.trim()}>
                  Save Week
                </Button>
              </form>
            )}
            <div className="ui-rubber-scroll" data-overscroll="contain" style={{ overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: 8, maxHeight: 300 }}>
              {savedMenus.length === 0 ? (
                <div style={{ textAlign: "center", padding: "var(--space-4)", color: "var(--muted)" }}>
                  No saved menus yet. Save a week plan to reuse it anytime!
                </div>
              ) : (
                savedMenus.map((menu: SavedMenu): ReactElement => (
                  <div
                    key={menu.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "var(--px-10) var(--px-14)",
                      borderRadius: "var(--radius-md)",
                      border: "var(--px-1) solid var(--border)",
                      background: "var(--surface-alt)"
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>{menu.name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>{menu.items.length} meals</div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <Button type="button" variant="secondary" size="sm" data-testid="planner.menu_apply_btn" onClick={(): void => onApplyMenu(menu)}>
                        Apply
                      </Button>
                      {onRequestDeleteMenu && (
                        <IconButton
                          variant="ghost"
                          size="sm"
                          icon={<TrashIcon width={16} height={16} />}
                          aria-label={`Delete ${menu.name}`}
                          onClick={(): void => onRequestDeleteMenu(menu)}
                        />
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </Dialog>
      )}

      {deletingMenu && (
        <ConfirmDialog
          isOpen
          title="Delete Menu"
          message={`Are you sure you want to delete saved menu "${deletingMenu.name}"?`}
          confirmLabel="Delete"
          isDanger
          onConfirm={onConfirmDeleteMenu}
          onCancel={onCancelDeleteMenu}
        />
      )}
    </>
  );
};
