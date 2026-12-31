import type { DragEvent, FC, ReactElement, RefObject } from "react";
import type { MealPlanEntry, Recipe } from "../../domain/recipe/types";
import type { CalendarGridDay } from "../../domain/planner/calendarGrid";
import { resolvePhotoUrl } from "../../domain/recipe/photoPipeline";
import { BookOpenIcon, ChefHatIcon, ClockIcon, PlusIcon, StarIcon } from "../../ui/icons";
import { TOOLTIPS } from "../../config/tooltips";
import styles from "./MealPlannerView.module.css";

export function renderPlannerSlotIcon(slotName: string): ReactElement {
  const norm = slotName.toLowerCase();
  if (norm.includes("breakfast") || norm.includes("brunch")) return <BookOpenIcon width={13} height={13} />;
  if (norm.includes("lunch")) return <ClockIcon width={13} height={13} />;
  if (norm.includes("dinner") || norm.includes("supper")) return <ChefHatIcon width={13} height={13} />;
  return <StarIcon width={13} height={13} />;
}

interface WeekDayColumnInfo {
  dateStr: string;
  label: string;
  dayName: string;
  isToday: boolean;
  dateNumber: number;
}

interface PlannerWeekGridProps {
  weekGridWrapperRef: RefObject<HTMLDivElement | null>;
  weekDays: WeekDayColumnInfo[];
  slots: string[];
  currentWeekEntries: MealPlanEntry[];
  recipeMap: Map<string, Recipe>;
  draggedMealId: string | null;
  dropTarget: { date: string; slot: string } | null;
  onSetDraggedMealId: (id: string | null) => void;
  onSetDropTarget: (target: { date: string; slot: string } | null) => void;
  onStartAutoScroll: () => void;
  onStopAutoScroll: () => void;
  onDragMouseX: (x: number) => void;
  onDragOverWrapper: (e: DragEvent<HTMLDivElement>) => void;
  onDropMeal: (draggedId: string | null, dateStr: string, slotName: string) => void;
  onOpenMealDetail: (entry: MealPlanEntry) => void;
  onOpenAddModal: (dateStr: string, slotName: string) => void;
}

export const PlannerWeekGrid: FC<PlannerWeekGridProps> = ({
  weekGridWrapperRef,
  weekDays,
  slots,
  currentWeekEntries,
  recipeMap,
  draggedMealId,
  dropTarget,
  onSetDraggedMealId,
  onSetDropTarget,
  onStartAutoScroll,
  onStopAutoScroll,
  onDragMouseX,
  onDragOverWrapper,
  onDropMeal,
  onOpenMealDetail,
  onOpenAddModal
}): ReactElement => (
  <div
    ref={weekGridWrapperRef}
    className={styles.weekGridWrapper}
    role="region"
    aria-label="Weekly meal calendar"
    tabIndex={0}
    onDragOver={onDragOverWrapper}
    style={{ scrollSnapType: draggedMealId ? "none" : undefined }}
  >
    <div className={styles.weekGrid}>
      {weekDays.map((day: WeekDayColumnInfo): ReactElement => {
        const dayEntries = currentWeekEntries.filter((e: MealPlanEntry): boolean => e.date === day.dateStr);
        return (
          <div key={day.dateStr} data-date={day.dateStr} className={styles.dayColumn}>
            <div className={`${styles.dayHeader} ${day.isToday ? styles.todayHeader : ""}`}>
              <span className={styles.dayName}>{day.dayName}</span>
              <div className={`${styles.dateBadge} ${day.isToday ? styles.dateBadgeToday : ""}`}>
                {day.dateNumber}
              </div>
            </div>

            <div className={styles.daySlots}>
              {slots.map((slotName: string): ReactElement => {
                const slotEntries = dayEntries.filter((e: MealPlanEntry): boolean => e.slot === slotName);
                const isDropActive = dropTarget?.date === day.dateStr && dropTarget?.slot === slotName;

                return (
                  <div
                    key={slotName}
                    className={`${styles.slotBox} ${isDropActive ? styles.slotBoxDropTarget : ""}`}
                    onDragOver={(e): void => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      onDragOverWrapper(e);
                    }}
                    onDragEnter={(e): void => {
                      e.preventDefault();
                      onSetDropTarget({ date: day.dateStr, slot: slotName });
                    }}
                    onDragLeave={(e): void => {
                      if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                      if (dropTarget?.date === day.dateStr && dropTarget?.slot === slotName) onSetDropTarget(null);
                    }}
                    onDrop={(e): void => {
                      e.preventDefault();
                      const mealId =
                        e.dataTransfer.getData("application/x-openrecipebook-meal") ||
                        e.dataTransfer.getData("text/plain") ||
                        draggedMealId;
                      onDropMeal(mealId, day.dateStr, slotName);
                    }}
                  >
                    <div className={styles.slotHeaderRow}>
                      <span className={styles.slotIconBadge}>{renderPlannerSlotIcon(slotName)}</span>
                      <span className={styles.slotLabel}>{slotName}</span>
                    </div>

                    {slotEntries.map((entry: MealPlanEntry): ReactElement => {
                      const recipe = entry.recipeId ? recipeMap.get(entry.recipeId) : undefined;
                      const title = recipe ? recipe.title : entry.freeText || "Custom Meal";
                      const isDragging = draggedMealId === entry.id;
                      const photoUrl = recipe?.photoIds?.[0] ? resolvePhotoUrl(recipe.photoIds[0]) : undefined;

                      return (
                        <div
                          key={entry.id}
                          role="button"
                          tabIndex={0}
                          data-testid="planner.meal_card"
                          className={`${styles.mealCard} ${isDragging ? styles.mealCardDragging : ""}`}
                          draggable={true}
                          onDragStart={(e): void => {
                            e.dataTransfer.setData("application/x-openrecipebook-meal", entry.id);
                            e.dataTransfer.setData("text/plain", entry.id);
                            e.dataTransfer.effectAllowed = "move";
                            onSetDraggedMealId(entry.id);
                            onDragMouseX(e.clientX);
                            onStartAutoScroll();
                          }}
                          onDragEnd={(): void => {
                            onStopAutoScroll();
                            onSetDraggedMealId(null);
                            onSetDropTarget(null);
                          }}
                          onClick={(): void => onOpenMealDetail(entry)}
                          onKeyDown={(e): void => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onOpenMealDetail(entry);
                            }
                          }}
                          title={TOOLTIPS.mealDragOrEdit}
                        >
                          {photoUrl ? (
                            <img
                              src={photoUrl}
                              alt=""
                              className={styles.mealThumb}
                              onError={(e): void => {
                                (e.target as HTMLElement).style.display = "none";
                              }}
                            />
                          ) : (
                            <div className={styles.mealThumbFallback}>{renderPlannerSlotIcon(slotName)}</div>
                          )}

                          <div className={styles.mealInfo}>
                            <div className={styles.mealTitle}>{title}</div>
                            <div className={styles.mealMeta}>
                              {entry.multiplier !== 1 && (
                                <span className={styles.multiplierBadge}>{entry.multiplier}x</span>
                              )}
                              {recipe?.totalMinutes ? (
                                <span className={styles.timeBadge}>{recipe.totalMinutes}m</span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      data-testid="planner.add_slot_btn"
                      className={styles.addSlotBtn}
                      onClick={(): void => onOpenAddModal(day.dateStr, slotName)}
                      aria-label={`Add meal to ${day.dayName} ${slotName}`}
                    >
                      <PlusIcon width={13} height={13} style={{ marginRight: 4 }} />
                      Add
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

interface PlannerMonthGridProps {
  monthGridDays: CalendarGridDay[];
  entries: MealPlanEntry[];
  recipeMap: Map<string, Recipe>;
  onSelectDay: (day: CalendarGridDay) => void;
}

export const PlannerMonthGrid: FC<PlannerMonthGridProps> = ({
  monthGridDays,
  entries,
  recipeMap,
  onSelectDay
}): ReactElement => (
  <div className={styles.monthGrid}>
    {monthGridDays.map((calDay: CalendarGridDay): ReactElement => {
      const dayEntries = entries.filter((e: MealPlanEntry): boolean => e.date === calDay.dateStr);
      return (
        <div
          key={calDay.dateStr}
          role="button"
          tabIndex={0}
          data-testid="planner.month_cell"
          data-date={calDay.dateStr}
          aria-current={calDay.isToday ? "date" : undefined}
          className={`${styles.monthCell} ${calDay.isToday ? styles.monthCellToday : ""}`}
          style={{ opacity: calDay.isCurrentMonth ? 1 : 0.45 }}
          onClick={(): void => onSelectDay(calDay)}
          onKeyDown={(e): void => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectDay(calDay);
            }
          }}
        >
          <div className={styles.monthCellHeader}>
            <span className={`${styles.monthDateBadge} ${calDay.isToday ? styles.monthDateBadgeToday : ""}`}>
              {calDay.dayNumber}
            </span>
            <span style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
              {dayEntries.length > 0 ? `${dayEntries.length} meals` : ""}
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 2, overflow: "hidden" }}>
            {dayEntries.slice(0, 3).map((entry: MealPlanEntry): ReactElement => {
              const recipe = entry.recipeId ? recipeMap.get(entry.recipeId) : undefined;
              return (
                <span key={entry.id} className={styles.monthMealDot}>
                  {recipe ? recipe.title : entry.freeText || "Meal"}
                </span>
              );
            })}
            {dayEntries.length > 3 && (
              <span style={{ fontSize: "0.75rem", color: "var(--muted)" }}>+{dayEntries.length - 3} more</span>
            )}
          </div>
        </div>
      );
    })}
  </div>
);
