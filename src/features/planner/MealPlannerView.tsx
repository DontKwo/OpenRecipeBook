import { useState, useMemo, useRef, useEffect, useLayoutEffect, type DragEvent, type FC, type FormEvent, type ReactElement } from "react";
import type { MealPlanEntry, Recipe, SavedMenu, SavedMenuItem } from "../../domain/recipe/types";
import { generateMonthGrid, formatMonthYearHeader } from "../../domain/planner/calendarGrid";
import {
  calculateWeekMonday,
  createMealPlanEntry,
  filterEntriesForWeek,
  matchesSlotCategory
} from "../../domain/planner/plannerService";
import {
  BookOpenIcon,
  BookmarkIcon,
  CalendarIcon,
  ChevronLeft,
  ChevronRight,
  CopyIcon,
  MoreIcon,
  PlusIcon,
  ShoppingCartIcon
} from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { Menu } from "../../ui/Menu";
import { useToast } from "../../ui/Toast";
import { PlannerMonthGrid, PlannerWeekGrid } from "./PlannerGrids";
import { PlannerModals } from "./PlannerModals";
import styles from "./MealPlannerView.module.css";

export interface MealPlannerViewProps {
  entries: MealPlanEntry[];
  recipes: Recipe[];
  savedMenus?: SavedMenu[];
  onSaveEntry: (entry: MealPlanEntry) => void;
  onSaveMultipleEntries?: (entries: MealPlanEntry[]) => void;
  onDeleteEntry: (entryId: string) => void;
  onAddMealsToShoppingList: (entries: MealPlanEntry[]) => void;
  onSaveMenu?: (menu: SavedMenu) => void;
  onDeleteMenu?: (menuId: string) => void;
}

const DEFAULT_SLOTS: string[] = ["Breakfast", "Lunch", "Dinner", "Snack"];

export const MealPlannerView: FC<MealPlannerViewProps> = ({
  entries,
  recipes,
  savedMenus = [],
  onSaveEntry,
  onSaveMultipleEntries,
  onDeleteEntry,
  onAddMealsToShoppingList,
  onSaveMenu,
  onDeleteMenu
}): ReactElement => {
  const { showToast } = useToast();
  const [viewMode, setViewMode] = useState<"week" | "month">("week");
  const [slots, setSlots] = useState<string[]>(DEFAULT_SLOTS);
  const [showSlotsModal, setShowSlotsModal] = useState<boolean>(false);
  const [newSlotInput, setNewSlotInput] = useState<string>("");
  const [deletingSlotName, setDeletingSlotName] = useState<string | null>(null);
  const [currentWeekStart, setCurrentWeekStart] = useState<Date>(() => calculateWeekMonday(new Date()));
  const [currentMonthYear, setCurrentMonthYear] = useState<{ year: number; month: number }>(() => {
    const today = new Date();
    return { year: today.getFullYear(), month: today.getMonth() };
  });

  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [modalDate, setModalDate] = useState<string>("");
  const [modalSlot, setModalSlot] = useState<string>("Dinner");
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [customDishText, setCustomDishText] = useState<string>("");
  const [modalMultiplier, setModalMultiplier] = useState<number>(1);
  const [activeMealEntry, setActiveMealEntry] = useState<MealPlanEntry | null>(null);
  const [moveDate, setMoveDate] = useState<string>("");
  const [moveSlot, setMoveSlot] = useState<string>("Dinner");
  const [showMenusModal, setShowMenusModal] = useState<boolean>(false);
  const [showSaveWeekModal, setShowSaveWeekModal] = useState<boolean>(false);
  const [newMenuName, setNewMenuName] = useState<string>("");
  const [deletingMenu, setDeletingMenu] = useState<SavedMenu | null>(null);

  const weekGridWrapperRef = useRef<HTMLDivElement | null>(null);
  const weekScrollTarget = useRef<string | null>(null);
  const [draggedMealId, setDraggedMealId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ date: string; slot: string } | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const dragMouseXRef = useRef<number | null>(null);

  const stopAutoScroll = (): void => {
    if (autoScrollRafRef.current !== null) {
      cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
    dragMouseXRef.current = null;
  };

  const startAutoScroll = (): void => {
    if (autoScrollRafRef.current !== null) return;
    const tick = (): void => {
      const wrapper = weekGridWrapperRef.current;
      const mouseX = dragMouseXRef.current;
      if (wrapper && mouseX !== null) {
        const rect = wrapper.getBoundingClientRect();
        const threshold = 120;
        if (mouseX > rect.right - threshold) {
          wrapper.scrollLeft += Math.max(5, Math.round((Math.min(threshold, mouseX - (rect.right - threshold)) / threshold) * 24));
        } else if (mouseX < rect.left + threshold) {
          wrapper.scrollLeft -= Math.max(5, Math.round((Math.min(threshold, rect.left + threshold - mouseX) / threshold) * 24));
        }
      }
      autoScrollRafRef.current = requestAnimationFrame(tick);
    };
    autoScrollRafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => (): void => stopAutoScroll(), []);

  useLayoutEffect((): void => {
    const grid = weekGridWrapperRef.current;
    if (!grid) return;
    const target = weekScrollTarget.current
      ? grid.querySelector<HTMLElement>(`[data-date="${weekScrollTarget.current}"]`)
      : null;
    grid.scrollTo({ left: target?.offsetLeft ?? 0 });
    weekScrollTarget.current = null;
  }, [currentWeekStart, viewMode]);

  const recipeMap = useMemo((): Map<string, Recipe> => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const currentWeekEntries = useMemo(() => filterEntriesForWeek(entries, currentWeekStart), [entries, currentWeekStart]);

  const weekDays = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = today.toISOString().split("T")[0];
    return Array.from({ length: 7 }, (_, index: number) => {
      const d = new Date(currentWeekStart);
      d.setDate(d.getDate() + index);
      const dateStr = d.toISOString().split("T")[0];
      return {
        dateStr,
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        dayName: d.toLocaleDateString("en-US", { weekday: "short" }),
        isToday: dateStr === todayStr,
        dateNumber: d.getDate()
      };
    });
  }, [currentWeekStart]);

  const monthGridDays = useMemo(
    () => generateMonthGrid(currentMonthYear.year, currentMonthYear.month),
    [currentMonthYear]
  );
  const visibleEntries = useMemo((): MealPlanEntry[] => {
    if (viewMode === "week") return currentWeekEntries;
    const monthDates = new Set(monthGridDays.filter((day): boolean => day.isCurrentMonth).map((day): string => day.dateStr));
    return entries.filter((entry: MealPlanEntry): boolean => monthDates.has(entry.date));
  }, [viewMode, currentWeekEntries, entries, monthGridDays]);

  const commitBatchEntries = (batch: MealPlanEntry[]): void => {
    if (onSaveMultipleEntries) onSaveMultipleEntries(batch);
    else for (const entry of batch) onSaveEntry(entry);
  };

  const handleSuggestPlan = (): void => {
    if (recipes.length === 0) {
      showToast("No recipes available to plan");
      return;
    }
    const existingKeys = new Set(currentWeekEntries.map((e) => `${e.date}__${e.slot}`));
    const usedRecipeIds = new Set(currentWeekEntries.map((e) => e.recipeId).filter(Boolean));
    const newEntries: MealPlanEntry[] = [];
    const unfilledSlots: string[] = [];

    for (const day of weekDays) {
      for (const slot of slots) {
        const key = `${day.dateStr}__${slot}`;
        if (existingKeys.has(key)) continue;
        const matchingRecipes = recipes.filter((r) => matchesSlotCategory(r, slot));
        if (matchingRecipes.length === 0) {
          if (!unfilledSlots.includes(slot)) unfilledSlots.push(slot);
          continue;
        }
        const unused = matchingRecipes.filter((r) => !usedRecipeIds.has(r.id));
        const candidatePool = (unused.length > 0 ? unused : [...matchingRecipes]).sort(
          (a, b) => (b.favorite ? 10 : 0) + (b.rating || 0) - ((a.favorite ? 10 : 0) + (a.rating || 0))
        );
        const picked = candidatePool[0];
        if (picked) {
          usedRecipeIds.add(picked.id);
          newEntries.push({
            id: `meal-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            date: day.dateStr,
            slot,
            recipeId: picked.id,
            multiplier: 1
          });
          existingKeys.add(key);
        }
      }
    }

    if (newEntries.length > 0) {
      commitBatchEntries(newEntries);
      showToast(
        unfilledSlots.length > 0
          ? `Suggested ${newEntries.length} tagged meals. (Tag recipes with ${unfilledSlots.join(", ")} to fill open slots)`
          : `Suggested full plan with ${newEntries.length} tag-matched meals`
      );
    } else {
      showToast(
        unfilledSlots.length > 0
          ? `Could not suggest plan: no recipes tagged for ${unfilledSlots.join(", ")}`
          : "All slots for this week are already filled"
      );
    }
  };

  const handleCopyPreviousWeek = (): void => {
    const prevMonday = new Date(currentWeekStart);
    prevMonday.setDate(prevMonday.getDate() - 7);
    const prevEntries = filterEntriesForWeek(entries, prevMonday);
    if (prevEntries.length === 0) {
      showToast("No meals found in the previous week to copy");
      return;
    }
    const batch: MealPlanEntry[] = prevEntries.map((old) => {
      const nextDate = new Date(`${old.date}T00:00:00`);
      nextDate.setDate(nextDate.getDate() + 7);
      return {
        ...old,
        id: `meal-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        date: nextDate.toISOString().split("T")[0]
      };
    });
    commitBatchEntries(batch);
    showToast(`Copied ${batch.length} meals from previous week`);
  };

  const handleDropMeal = (draggedId: string | null, targetDate: string, targetSlot: string): void => {
    stopAutoScroll();
    const idToMove = draggedId || draggedMealId;
    setDraggedMealId(null);
    setDropTarget(null);
    const entry = idToMove ? entries.find((e) => e.id === idToMove) : undefined;
    if (!entry || (entry.date === targetDate && entry.slot === targetSlot)) return;
    onSaveEntry({ ...entry, date: targetDate, slot: targetSlot });
    const title = entry.recipeId ? recipeMap.get(entry.recipeId)?.title : entry.freeText || "Meal";
    showToast(`Moved "${title}" to ${targetSlot}`);
  };

  const handleSaveWeekAsMenu = (e: FormEvent): void => {
    e.preventDefault();
    const name = newMenuName.trim();
    if (!name || currentWeekEntries.length === 0) return;
    const msPerDay = 86400000;
    const items: SavedMenuItem[] = [];
    for (const entry of currentWeekEntries) {
      const diffDays = Math.round((new Date(`${entry.date}T00:00:00`).getTime() - currentWeekStart.getTime()) / msPerDay);
      if (diffDays >= 0 && diffDays < 7) {
        items.push({ dayOffset: diffDays, slot: entry.slot, recipeId: entry.recipeId, freeText: entry.freeText, multiplier: entry.multiplier });
      }
    }
    onSaveMenu?.({ id: `menu-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`, name, createdAt: new Date().toISOString(), items });
    setNewMenuName("");
    setShowSaveWeekModal(false);
    showToast(`Saved week meal plan "${name}"`);
  };

  const weekRangeLabel = `${weekDays[0].label} - ${weekDays[6].label}`;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>Meal plan</h1>
        <div className={styles.headerRowDesktop}>
          <div className={styles.navGroup}>
            <IconButton
              variant="secondary"
              size="sm"
              icon={<ChevronLeft width={18} height={18} />}
              aria-label={viewMode === "week" ? "Previous week" : "Previous month"}
              onClick={(): void => {
                if (viewMode === "week") {
                  const next = new Date(currentWeekStart);
                  next.setDate(next.getDate() - 7);
                  setCurrentWeekStart(next);
                } else {
                  setCurrentMonthYear((p) => (p.month === 0 ? { year: p.year - 1, month: 11 } : { year: p.year, month: p.month - 1 }));
                }
              }}
            />
            <span className={styles.dateRangeText} aria-live="polite">
              {viewMode === "week" ? weekRangeLabel : formatMonthYearHeader(currentMonthYear.year, currentMonthYear.month)}
            </span>
            <IconButton
              variant="secondary"
              size="sm"
              icon={<ChevronRight width={18} height={18} />}
              aria-label={viewMode === "week" ? "Next week" : "Next month"}
              onClick={(): void => {
                if (viewMode === "week") {
                  const next = new Date(currentWeekStart);
                  next.setDate(next.getDate() + 7);
                  setCurrentWeekStart(next);
                } else {
                  setCurrentMonthYear((p) => (p.month === 11 ? { year: p.year + 1, month: 0 } : { year: p.year, month: p.month + 1 }));
                }
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="planner.today_btn"
              onClick={(): void => {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                if (viewMode === "week") weekScrollTarget.current = today.toISOString().split("T")[0];
                setCurrentWeekStart(calculateWeekMonday(today));
                setCurrentMonthYear({ year: today.getFullYear(), month: today.getMonth() });
              }}
            >
              Today
            </Button>
          </div>

          <div className={styles.actionGroup}>
            <SegmentedControl
              name="Calendar view"
              options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }]}
              value={viewMode}
              onChange={(val: string): void => setViewMode(val as "week" | "month")}
              size="sm"
            />
            <Button
              type="button"
              variant="primary"
              size="sm"
              data-testid="planner.add_to_shopping_btn"
              icon={<ShoppingCartIcon width={16} height={16} />}
              onClick={(): void => onAddMealsToShoppingList(visibleEntries)}
              disabled={visibleEntries.length === 0}
            >
              {viewMode === "week" ? "Add to Shopping" : "Add month to Shopping"}
            </Button>
            {viewMode === "week" && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="planner.save_week_btn"
                icon={<BookmarkIcon width={16} height={16} />}
                onClick={(): void => {
                  setNewMenuName(`Week of ${weekRangeLabel}`);
                  setShowSaveWeekModal(true);
                }}
                disabled={currentWeekEntries.length === 0}
              >
                Save Week
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="planner.saved_plans_btn"
              icon={<BookOpenIcon width={16} height={16} />}
              onClick={(): void => setShowMenusModal(true)}
            >
              Saved Plans{savedMenus.length > 0 ? ` (${savedMenus.length})` : ""}
            </Button>
            <Menu
              trigger={<IconButton variant="ghost" size="md" icon={<MoreIcon width={18} height={18} />} aria-label="Meal planner options" />}
              items={[
                {
                  id: "save-week",
                  icon: <BookmarkIcon width={16} height={16} />,
                  label: "Save Current Week Plan",
                  onClick: (): void => {
                    setNewMenuName(`Week of ${weekRangeLabel}`);
                    setShowSaveWeekModal(true);
                  },
                  disabled: currentWeekEntries.length === 0
                },
                { id: "suggest", icon: <CalendarIcon width={16} height={16} />, label: "Suggest a Plan", onClick: handleSuggestPlan, disabled: recipes.length === 0 },
                { id: "copy-prev", icon: <CopyIcon width={16} height={16} />, label: "Copy Previous Week", onClick: handleCopyPreviousWeek },
                { id: "menus", icon: <BookOpenIcon width={16} height={16} />, label: `Saved Meal Plans (${savedMenus.length})`, onClick: (): void => setShowMenusModal(true) },
                { id: "slots", icon: <PlusIcon width={16} height={16} />, label: `Meal Slots (${slots.length})`, onClick: (): void => setShowSlotsModal(true) }
              ]}
            />
          </div>
        </div>
      </div>

      {visibleEntries.length === 0 && (
        <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--muted)" }}>
          {viewMode === "week" ? "Choose a meal slot to add a recipe." : "Choose a day to add a meal."}
        </p>
      )}

      {viewMode === "week" ? (
        <PlannerWeekGrid
          weekGridWrapperRef={weekGridWrapperRef}
          weekDays={weekDays}
          slots={slots}
          currentWeekEntries={currentWeekEntries}
          recipeMap={recipeMap}
          draggedMealId={draggedMealId}
          dropTarget={dropTarget}
          onSetDraggedMealId={setDraggedMealId}
          onSetDropTarget={setDropTarget}
          onStartAutoScroll={startAutoScroll}
          onStopAutoScroll={stopAutoScroll}
          onDragMouseX={(x: number): void => {
            dragMouseXRef.current = x;
          }}
          onDragOverWrapper={(e: DragEvent<HTMLDivElement>): void => {
            dragMouseXRef.current = e.clientX;
            startAutoScroll();
          }}
          onDropMeal={handleDropMeal}
          onOpenMealDetail={(entry): void => {
            setActiveMealEntry(entry);
            setMoveDate(entry.date);
            setMoveSlot(entry.slot);
          }}
          onOpenAddModal={(dateStr, slotName): void => {
            setModalDate(dateStr);
            setModalSlot(slotName);
            setSelectedRecipe(null);
            setCustomDishText("");
            setModalMultiplier(1);
            setShowAddModal(true);
          }}
        />
      ) : (
        <PlannerMonthGrid
          monthGridDays={monthGridDays}
          entries={entries}
          recipeMap={recipeMap}
          onSelectDay={(day): void => {
            weekScrollTarget.current = day.dateStr;
            setCurrentWeekStart(calculateWeekMonday(new Date(day.year, day.month, day.dayNumber)));
            setViewMode("week");
          }}
        />
      )}

      <PlannerModals
        recipes={recipes}
        recipeMap={recipeMap}
        slots={slots}
        defaultSlots={DEFAULT_SLOTS}
        onResetSlots={(): void => setSlots(DEFAULT_SLOTS)}
        showAddModal={showAddModal}
        modalDate={modalDate}
        onChangeModalDate={setModalDate}
        modalSlot={modalSlot}
        onChangeModalSlot={setModalSlot}
        selectedRecipe={selectedRecipe}
        onSelectRecipe={setSelectedRecipe}
        customDishText={customDishText}
        onChangeCustomDishText={setCustomDishText}
        modalMultiplier={modalMultiplier}
        onChangeModalMultiplier={setModalMultiplier}
        onCloseAddModal={(): void => setShowAddModal(false)}
        onSaveAddModal={(): void => {
          const title = selectedRecipe ? selectedRecipe.title : customDishText.trim();
          if (!modalDate || !title) return;
          onSaveEntry(createMealPlanEntry(modalDate, modalSlot, selectedRecipe?.id, selectedRecipe ? undefined : customDishText.trim(), modalMultiplier));
          setShowAddModal(false);
          showToast(`Added "${title}" to ${modalSlot}`);
        }}
        activeMealEntry={activeMealEntry}
        onCloseMealDetail={(): void => setActiveMealEntry(null)}
        moveDate={moveDate}
        onChangeMoveDate={setMoveDate}
        moveSlot={moveSlot}
        onChangeMoveSlot={setMoveSlot}
        onDeleteMeal={(entry): void => {
          const title = entry.recipeId ? recipeMap.get(entry.recipeId)?.title || "Meal" : entry.freeText || "Meal";
          onDeleteEntry(entry.id);
          setActiveMealEntry(null);
          showToast({ message: `Removed "${title}" from plan`, undo: (): void => onSaveEntry(entry), undoLabel: "Undo" });
        }}
        onDuplicateMeal={(): void => {
          if (!activeMealEntry) return;
          onSaveEntry({ ...activeMealEntry, id: `meal-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`, date: moveDate, slot: moveSlot });
          setActiveMealEntry(null);
          showToast(`Duplicated meal to ${moveSlot}`);
        }}
        onMoveMeal={(): void => {
          if (!activeMealEntry) return;
          onSaveEntry({ ...activeMealEntry, date: moveDate, slot: moveSlot });
          setActiveMealEntry(null);
          showToast(`Moved meal to ${moveSlot}`);
        }}
        showSlotsModal={showSlotsModal}
        onCloseSlotsModal={(): void => setShowSlotsModal(false)}
        newSlotInput={newSlotInput}
        onChangeNewSlotInput={setNewSlotInput}
        onAddSlot={(e): void => {
          e.preventDefault();
          const trimmed = newSlotInput.trim();
          if (trimmed && !slots.includes(trimmed)) {
            setSlots((prev) => [...prev, trimmed]);
            setNewSlotInput("");
          }
        }}
        onRequestDeleteSlot={setDeletingSlotName}
        deletingSlotName={deletingSlotName}
        onConfirmDeleteSlot={(): void => {
          if (deletingSlotName && slots.length > 1) {
            setSlots((prev) => prev.filter((s) => s !== deletingSlotName));
            setDeletingSlotName(null);
          }
        }}
        onCancelDeleteSlot={(): void => setDeletingSlotName(null)}
        showSaveWeekModal={showSaveWeekModal}
        onCloseSaveWeekModal={(): void => setShowSaveWeekModal(false)}
        weekRangeLabel={weekRangeLabel}
        currentWeekEntryCount={currentWeekEntries.length}
        newMenuName={newMenuName}
        onChangeNewMenuName={setNewMenuName}
        onSaveWeekAsMenu={handleSaveWeekAsMenu}
        showMenusModal={showMenusModal}
        onCloseMenusModal={(): void => setShowMenusModal(false)}
        savedMenus={savedMenus}
        onApplyMenu={(menu): void => {
          const batch: MealPlanEntry[] = menu.items.map((item) => {
            const targetDate = new Date(currentWeekStart);
            targetDate.setDate(targetDate.getDate() + item.dayOffset);
            return {
              id: `meal-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              date: targetDate.toISOString().split("T")[0],
              slot: item.slot,
              recipeId: item.recipeId,
              freeText: item.freeText,
              multiplier: item.multiplier
            };
          });
          commitBatchEntries(batch);
          setShowMenusModal(false);
          showToast(`Applied menu "${menu.name}" to this week`);
        }}
        onRequestDeleteMenu={onDeleteMenu ? setDeletingMenu : undefined}
        deletingMenu={deletingMenu}
        onConfirmDeleteMenu={(): void => {
          if (!deletingMenu || !onDeleteMenu) return;
          onDeleteMenu(deletingMenu.id);
          showToast(`Deleted menu "${deletingMenu.name}"`);
          setDeletingMenu(null);
        }}
        onCancelDeleteMenu={(): void => setDeletingMenu(null)}
      />
    </div>
  );
};
