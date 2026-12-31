import type { ChangeEvent, FC, FormEvent, ReactElement } from "react";
import type { Ingredient, Recipe, Step } from "../../domain/recipe/types";
import { scaleIngredient } from "../../domain/scaling/scaleIngredient";
import { formatTimerCountdown } from "../../domain/recipe/timerDetector";
import { PlusIcon, XIcon } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import styles from "./CookModeView.module.css";

export interface ActiveTimer {
  id: string;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
}

export type ActiveDrawer = "none" | "ingredients" | "steps" | "timers";

interface CookModeDrawersProps {
  recipe: Recipe;
  multiplier: number;
  activeDrawer: ActiveDrawer;
  onCloseDrawer: () => void;
  checkedIngredients: Record<string, boolean>;
  onToggleIngredient: (ingredientId: string) => void;
  allSteps: Step[];
  currentStepIndex: number;
  completedSteps: Record<number, boolean>;
  onSelectStep: (idx: number) => void;
  onToggleStepCompleted: (idx: number) => void;
  activeTimers: ActiveTimer[];
  onRemoveTimer: (id: string) => void;
  onOpenCustomTimer: () => void;
  showCustomTimerModal: boolean;
  onCloseCustomTimerModal: () => void;
  customTimerLabel: string;
  onChangeCustomTimerLabel: (v: string) => void;
  customTimerMinutes: number;
  onChangeCustomTimerMinutes: (v: number) => void;
  customTimerSeconds: number;
  onChangeCustomTimerSeconds: (v: number) => void;
  onSubmitCustomTimer: (e: FormEvent) => void;
}

export const CookModeDrawers: FC<CookModeDrawersProps> = ({
  recipe,
  multiplier,
  activeDrawer,
  onCloseDrawer,
  checkedIngredients,
  onToggleIngredient,
  allSteps,
  currentStepIndex,
  completedSteps,
  onSelectStep,
  onToggleStepCompleted,
  activeTimers,
  onRemoveTimer,
  onOpenCustomTimer,
  showCustomTimerModal,
  onCloseCustomTimerModal,
  customTimerLabel,
  onChangeCustomTimerLabel,
  customTimerMinutes,
  onChangeCustomTimerMinutes,
  customTimerSeconds,
  onChangeCustomTimerSeconds,
  onSubmitCustomTimer
}): ReactElement => (
  <>
    {activeDrawer !== "none" && (
      <div
        role="presentation"
        data-testid="cook_mode.drawer_backdrop"
        className={styles.drawerBackdrop}
        onClick={onCloseDrawer}
        onKeyDown={(e): void => {
          if (e.key === "Escape") onCloseDrawer();
        }}
        aria-hidden="true"
      />
    )}

    {activeDrawer === "ingredients" && (
      <div className={styles.drawer}>
        <div className={styles.drawerHeader}>
          <h3 className={styles.drawerTitle}>Ingredients ({multiplier}x Scale)</h3>
          <IconButton variant="ghost" size="sm" icon={<XIcon width={18} height={18} />} aria-label="Close ingredients" onClick={onCloseDrawer} />
        </div>

        <div className={styles.drawerBody}>
          {recipe.ingredientGroups.map((group, gIdx: number): ReactElement => (
            <div key={gIdx} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {group.heading && (
                <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--muted)" }}>
                  {group.heading}
                </span>
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {group.items.map((item: Ingredient): ReactElement => {
                  const scaled = scaleIngredient(item, multiplier);
                  const isChecked = Boolean(checkedIngredients[item.id]);

                  return (
                    <label
                      key={item.id}
                      className={styles.ingredientCheckboxRow}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "var(--px-6) var(--px-8)",
                        borderRadius: "var(--radius-sm)",
                        background: isChecked ? "transparent" : "var(--surface-alt)",
                        cursor: "pointer",
                        textDecoration: isChecked ? "line-through" : "none",
                        color: isChecked ? "var(--muted)" : "var(--text)",
                        fontSize: "0.9375rem"
                      }}
                    >
                      <input
                        type="checkbox"
                        data-testid="cook_mode.ingredient_checkbox"
                        checked={isChecked}
                        onChange={(): void => onToggleIngredient(item.id)}
                        style={{ width: 18, height: 18, cursor: "pointer" }}
                      />
                      <span>{scaled.formattedText}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    )}

    {activeDrawer === "steps" && (
      <div className={styles.drawer}>
        <div className={styles.drawerHeader}>
          <h3 className={styles.drawerTitle}>Steps Overview</h3>
          <IconButton variant="ghost" size="sm" icon={<XIcon width={18} height={18} />} aria-label="Close steps overview" onClick={onCloseDrawer} />
        </div>

        <div className={styles.drawerBody}>
          {allSteps.map((step: Step, idx: number): ReactElement => {
            const isCurrent = idx === currentStepIndex;
            const isDone = Boolean(completedSteps[idx]);

            return (
              <div
                key={step.id || idx}
                role="button"
                tabIndex={0}
                data-testid="cook_mode.step_row"
                onClick={(): void => onSelectStep(idx)}
                onKeyDown={(e): void => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectStep(idx);
                  }
                }}
                style={{
                  padding: "var(--px-8) var(--px-12)",
                  borderRadius: "var(--radius-md)",
                  background: isCurrent ? "var(--surface-alt)" : "transparent",
                  border: `var(--px-1) solid ${isCurrent ? "var(--accent)" : "var(--border)"}`,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10
                }}
              >
                <input
                  type="checkbox"
                  data-testid="cook_mode.step_done_checkbox"
                  aria-label={`Mark step ${idx + 1} completed`}
                  checked={isDone}
                  onClick={(e): void => e.stopPropagation()}
                  onChange={(): void => onToggleStepCompleted(idx)}
                  style={{ marginTop: 3, cursor: "pointer" }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 700, color: isCurrent ? "var(--accent)" : "var(--muted)" }}>
                    Step {idx + 1}
                  </div>
                  <div
                    style={{
                      fontSize: "0.875rem",
                      lineHeight: 1.4,
                      textDecoration: isDone ? "line-through" : "none",
                      color: isDone ? "var(--muted)" : "var(--text)"
                    }}
                  >
                    {step.text}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    )}

    {activeDrawer === "timers" && (
      <div className={styles.drawer}>
        <div className={styles.drawerHeader}>
          <h3 className={styles.drawerTitle}>Active & Custom Timers</h3>
          <IconButton variant="ghost" size="sm" icon={<XIcon width={18} height={18} />} aria-label="Close timers" onClick={onCloseDrawer} />
        </div>

        <div className={styles.drawerBody}>
          <Button type="button" data-testid="cook_mode.add_timer_btn" variant="primary" icon={<PlusIcon width={16} height={16} />} onClick={onOpenCustomTimer}>
            Add Countdown Timer
          </Button>

          {activeTimers.length === 0 ? (
            <p style={{ color: "var(--muted)", fontSize: "0.875rem", textAlign: "center", padding: "var(--space-4)" }}>
              No active countdown timers.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {activeTimers.map((timer: ActiveTimer): ReactElement => (
                <div
                  key={timer.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "var(--px-8) var(--px-12)",
                    borderRadius: "var(--radius-md)",
                    background: timer.remainingSeconds === 0 ? "var(--danger)" : "var(--surface-alt)",
                    color: timer.remainingSeconds === 0 ? "var(--accent-contrast)" : "var(--text)"
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{timer.label}</div>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: "1.25rem" }}>
                      {formatTimerCountdown(timer.remainingSeconds)}
                    </div>
                  </div>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    icon={<XIcon width={16} height={16} />}
                    aria-label={`Dismiss ${timer.label}`}
                    onClick={(): void => onRemoveTimer(timer.id)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )}

    {showCustomTimerModal && (
      <Dialog
        isOpen
        title="New Countdown Timer"
        onClose={onCloseCustomTimerModal}
        maxWidth={380}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, width: "100%" }}>
            <Button type="button" data-testid="cook_mode.timer_cancel_btn" variant="secondary" onClick={onCloseCustomTimerModal}>
              Cancel
            </Button>
            <Button type="button" data-testid="cook_mode.timer_start_btn" variant="primary" onClick={onSubmitCustomTimer}>
              Start Timer
            </Button>
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)", marginBottom: 4 }}>
              Label
            </label>
            <input
              type="text"
              data-testid="cook_mode.timer_label_input"
              aria-label="Countdown timer label"
              value={customTimerLabel}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeCustomTimerLabel(e.target.value)}
              style={{
                width: "100%",
                padding: "var(--px-8) var(--px-12)",
                borderRadius: "var(--radius-md)",
                border: "var(--px-1) solid var(--border)",
                background: "var(--surface)",
                color: "var(--text)"
              }}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)", marginBottom: 4 }}>
                Minutes
              </label>
              <input
                type="number"
                data-testid="cook_mode.timer_minutes_input"
                aria-label="Countdown timer minutes"
                onWheel={(e): void => e.currentTarget.blur()}
                min="0"
                max="1440"
                value={customTimerMinutes}
                onChange={(e: ChangeEvent<HTMLInputElement>): void =>
                  onChangeCustomTimerMinutes(Math.max(0, parseInt(e.target.value, 10) || 0))
                }
                style={{
                  width: "100%",
                  padding: "var(--px-8) var(--px-12)",
                  borderRadius: "var(--radius-md)",
                  border: "var(--px-1) solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--text)"
                }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)", marginBottom: 4 }}>
                Seconds
              </label>
              <input
                type="number"
                data-testid="cook_mode.timer_seconds_input"
                aria-label="Countdown timer seconds"
                onWheel={(e): void => e.currentTarget.blur()}
                min="0"
                max="59"
                value={customTimerSeconds}
                onChange={(e: ChangeEvent<HTMLInputElement>): void =>
                  onChangeCustomTimerSeconds(Math.max(0, parseInt(e.target.value, 10) || 0))
                }
                style={{
                  width: "100%",
                  padding: "var(--px-8) var(--px-12)",
                  borderRadius: "var(--radius-md)",
                  border: "var(--px-1) solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--text)"
                }}
              />
            </div>
          </div>
        </div>
      </Dialog>
    )}
  </>
);
