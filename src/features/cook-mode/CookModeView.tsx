import {
  useState,
  useEffect,
  useMemo,
  type FC,
  type ReactElement,
  type FormEvent,
  type ChangeEvent
} from "react";
import type { Recipe, Step, Ingredient } from "../../domain/recipe/types";
import { scaleIngredient } from "../../domain/scaling/scaleIngredient";
import { detectTimersInText, formatTimerCountdown, type DetectedTimer } from "../../domain/recipe/timerDetector";
import { ClockIcon, XIcon, CheckIcon, PlusIcon, BookOpenIcon, ListIcon } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { RichText } from "../../ui/RichText";
import styles from "./CookModeView.module.css";

export interface CookModeViewProps {
  recipe: Recipe;
  multiplier: number;
  onClose: () => void;
}

interface ActiveTimer {
  id: string;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
}

type ActiveDrawer = "none" | "ingredients" | "steps" | "timers";

export const CookModeView: FC<CookModeViewProps> = ({
  recipe,
  multiplier,
  onClose
}): ReactElement => {
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [activeTimers, setActiveTimers] = useState<ActiveTimer[]>([]);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>("none");
  const [showCustomTimerModal, setShowCustomTimerModal] = useState<boolean>(false);
  const [customTimerMinutes, setCustomTimerMinutes] = useState<number>(5);
  const [customTimerSeconds, setCustomTimerSeconds] = useState<number>(0);
  const [customTimerLabel, setCustomTimerLabel] = useState<string>("Custom");
  const [checkedIngredients, setCheckedIngredients] = useState<Record<string, boolean>>({});
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({});

  // Flatten all steps across direction groups
  const allSteps: Step[] = useMemo((): Step[] => {
    const list: Step[] = [];
    for (const group of recipe.directionGroups) {
      for (const step of group.steps) {
        list.push(step);
      }
    }
    return list;
  }, [recipe]);

  const currentStep = allSteps[currentStepIndex];

  // Screen Wake Lock
  useEffect(() => {
    let wakeLockSentinel: WakeLockSentinel | null = null;
    if ("wakeLock" in navigator) {
      navigator.wakeLock
        .request("screen")
        .then((sentinel: WakeLockSentinel): void => {
          wakeLockSentinel = sentinel;
        })
        .catch((): void => {
          // Wake lock not granted or supported
        });
    }

    return () => {
      wakeLockSentinel?.release().catch((): void => {});
    };
  }, []);

  // Timer interval ticker
  useEffect(() => {
    if (activeTimers.length === 0) return;

    const playTimerChime = (): void => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq: number, idx: number): void => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + idx * 0.16);
          gain.gain.setValueAtTime(0.2, now + idx * 0.16);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.35);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.16);
          osc.stop(now + idx * 0.16 + 0.38);
        });
      } catch {
        // Ignore audio context errors
      }
    };

    const intervalId = window.setInterval((): void => {
      setActiveTimers((prev: ActiveTimer[]): ActiveTimer[] => {
        return prev.map((timer: ActiveTimer): ActiveTimer => {
          if (timer.remainingSeconds <= 1) {
            playTimerChime();
            return { ...timer, remainingSeconds: 0 };
          }
          return { ...timer, remainingSeconds: timer.remainingSeconds - 1 };
        });
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [activeTimers.length]);

  const detectedTimers = useMemo((): DetectedTimer[] => {
    if (!currentStep) return [];
    return detectTimersInText(currentStep.text);
  }, [currentStep]);

  const startTimer = (timer: DetectedTimer): void => {
    const newTimer: ActiveTimer = {
      id: `timer-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      label: timer.label,
      totalSeconds: timer.seconds,
      remainingSeconds: timer.seconds
    };
    setActiveTimers((prev: ActiveTimer[]): ActiveTimer[] => [...prev, newTimer]);
  };

  const handleStartCustomTimer = (e: FormEvent): void => {
    e.preventDefault();
    const totalSecs = customTimerMinutes * 60 + customTimerSeconds;
    if (totalSecs <= 0) return;

    const newTimer: ActiveTimer = {
      id: `timer-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      label: customTimerLabel.trim() || "Custom",
      totalSeconds: totalSecs,
      remainingSeconds: totalSecs
    };
    setActiveTimers((prev: ActiveTimer[]): ActiveTimer[] => [...prev, newTimer]);
    setShowCustomTimerModal(false);
  };

  const removeTimer = (id: string): void => {
    setActiveTimers((prev: ActiveTimer[]): ActiveTimer[] =>
      prev.filter((t: ActiveTimer): boolean => t.id !== id)
    );
  };

  const toggleStepCompleted = (index: number): void => {
    setCompletedSteps((prev: Record<number, boolean>): Record<number, boolean> => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        if (currentStepIndex < allSteps.length - 1) {
          setCompletedSteps((prev: Record<number, boolean>): Record<number, boolean> => ({
            ...prev,
            [currentStepIndex]: true
          }));
          setCurrentStepIndex((prev: number): number => prev + 1);
        }
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        if (currentStepIndex > 0) {
          setCurrentStepIndex((prev: number): number => prev - 1);
        }
      } else if (e.key === "Escape") {
        if (activeDrawer !== "none") {
          setActiveDrawer("none");
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentStepIndex, allSteps.length, activeDrawer, onClose]);

  const stepFraction = (currentStepIndex + 1) / Math.max(allSteps.length, 1);
  const progressPercent = allSteps.length > 0 ? Math.round(stepFraction * 100) : 0;

  const totalIngredientsCount = recipe.ingredientGroups.reduce((acc: number, grp): number => acc + grp.items.length, 0);

  const toggleDrawer = (target: ActiveDrawer): void => {
    setActiveDrawer((prev: ActiveDrawer): ActiveDrawer => (prev === target ? "none" : target));
  };

  const handleNextStep = (): void => {
    setCompletedSteps((prev: Record<number, boolean>): Record<number, boolean> => ({
      ...prev,
      [currentStepIndex]: true
    }));
    if (currentStepIndex < allSteps.length - 1) {
      setCurrentStepIndex((prev: number): number => prev + 1);
    } else {
      onClose();
    }
  };

  const handlePrevStep = (): void => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev: number): number => prev - 1);
    }
  };

  return (
    <div className={styles.cookModeOverlay}>
      {/* Top progress line */}
      <div className={styles.progressBar}>
        <div
          className={styles.progressFill}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Top Bar: [X exit] [title flex:1 ellipsis over "Step 3 of 11"] [timers] [ingredients] [steps] */}
      <header className={styles.topBar}>
        <IconButton
          variant="ghost"
          size="md"
          icon={<XIcon width={20} height={20} />}
          aria-label="Exit Cook Mode"
          onClick={onClose}
        />

        <div className={styles.topBarTitleArea}>
          <h2 className={styles.topBarTitle}>{recipe.title}</h2>
          <span className={styles.topBarSubtitle}>
            Step {currentStepIndex + 1} of {allSteps.length}
            {multiplier !== 1 && ` · ${multiplier}x scale`}
          </span>
        </div>

        <div className={styles.topBarActions}>
          <Button
            type="button"
            data-testid="cook_mode.timers_btn"
            variant={activeDrawer === "timers" ? "primary" : "secondary"}
            size="sm"
            icon={<ClockIcon width={16} height={16} />}
            aria-label="Timers"
            onClick={(): void => toggleDrawer("timers")}
          >
            {activeTimers.length > 0 ? (
              <span>({activeTimers.length})</span>
            ) : null}
            <span className={styles.actionLabel}>Timers</span>
          </Button>

          <Button
            type="button"
            data-testid="cook_mode.ingredients_btn"
            variant={activeDrawer === "ingredients" ? "primary" : "secondary"}
            size="sm"
            icon={<BookOpenIcon width={16} height={16} />}
            aria-label="Ingredients"
            onClick={(): void => toggleDrawer("ingredients")}
          >
            <span>({totalIngredientsCount})</span>
            <span className={styles.actionLabel}>Ingredients</span>
          </Button>

          <Button
            type="button"
            data-testid="cook_mode.steps_btn"
            variant={activeDrawer === "steps" ? "primary" : "secondary"}
            size="sm"
            icon={<ListIcon width={16} height={16} />}
            aria-label="Steps"
            onClick={(): void => toggleDrawer("steps")}
          >
            <span>({currentStepIndex + 1}/{allSteps.length})</span>
            <span className={styles.actionLabel}>Steps</span>
          </Button>
        </div>
      </header>

      {/* Main Area: Large Step Display */}
      <div className={styles.mainArea}>
        <div className={styles.stepContent}>
          <div className={styles.stepNumber}>
            Step {currentStepIndex + 1} of {allSteps.length}
          </div>

          {currentStep && (
            <div className={styles.stepText}>
              <RichText content={currentStep.text} />
            </div>
          )}

          {currentStep?.note && (
            <div className={styles.stepNote}>
              Note: {currentStep.note}
            </div>
          )}

          {/* Inline detected timers */}
          {detectedTimers.length > 0 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", marginTop: "var(--space-4)" }}>
              {detectedTimers.map((dt: DetectedTimer): ReactElement => (
                <Button
                  key={dt.label}
                  type="button"
                  data-testid="cook_mode.detected_timer_btn"
                  variant="secondary"
                  size="sm"
                  icon={<ClockIcon width={15} height={15} />}
                  onClick={(): void => startTimer(dt)}
                >
                  Start {dt.label} ({Math.round(dt.seconds / 60)}m)
                </Button>
              ))}
            </div>
          )}

          {/* Manual Quick Timers */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center", marginTop: "var(--space-3)", alignItems: "center" }}>
            <span style={{ fontSize: "0.75rem", textTransform: "uppercase", fontWeight: 700, color: "var(--muted)", marginRight: 4 }}>
              Quick Timers:
            </span>
            {[1, 3, 5, 10, 15].map((mins) => (
              <button
                key={mins}
                type="button"
                data-testid="cook_mode.quick_timer_btn"
                onClick={(): void => startTimer({ label: `${mins}m Timer`, seconds: mins * 60 })}
                style={{
                  background: "var(--surface-alt)",
                  border: "var(--px-1) solid var(--border)",
                  borderRadius: "var(--radius-full)",
                  padding: "var(--px-3) var(--px-10)",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  color: "var(--text)"
                }}
              >
                +{mins}m
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Floating active timers strip */}
      {activeTimers.length > 0 && (
        <div
          className="ui-rubber-scroll"
          data-overscroll="contain"
          style={{
            overflowX: "auto",
            overscrollBehavior: "contain",
            background: "var(--surface)",
            borderTop: "var(--px-2) solid var(--accent)",
            padding: "var(--px-8) var(--px-16)",
            display: "flex",
            gap: 12,
            alignItems: "center"
          }}
        >
          {activeTimers.map((timer: ActiveTimer): ReactElement => (
            <div
              key={timer.id}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                background: timer.remainingSeconds === 0 ? "var(--danger)" : "var(--surface-alt)",
                color: timer.remainingSeconds === 0 ? "var(--accent-contrast)" : "var(--text)",
                padding: "var(--px-4) var(--px-12)",
                borderRadius: "var(--radius-full)",
                fontSize: "0.875rem",
                fontWeight: 600
              }}
            >
              <span>{timer.label}:</span>
              <span style={{ fontFamily: "var(--font-mono)" }}>
                {formatTimerCountdown(timer.remainingSeconds)}
              </span>
              <IconButton
                variant="ghost"
                size="sm"
                icon={<XIcon width={12} height={12} />}
                aria-label={`Close ${timer.label} timer`}
                onClick={(): void => removeTimer(timer.id)}
              />
            </div>
          ))}
        </div>
      )}

      {/* Bottom Bar: Previous / Next Step */}
      <footer className={styles.bottomBar}>
        <Button
          type="button"
          data-testid="cook_mode.prev_step_btn"
          variant="secondary"
          size="lg"
          onClick={handlePrevStep}
          disabled={currentStepIndex === 0}
        >
          Previous
        </Button>

        <Button
          type="button"
          data-testid="cook_mode.next_step_btn"
          variant="primary"
          size="lg"
          onClick={handleNextStep}
        >
          {currentStepIndex >= allSteps.length - 1 ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <CheckIcon width={18} height={18} />
              Complete Cook Session
            </span>
          ) : (
            "Next Step"
          )}
        </Button>
      </footer>

      {/* Backdrop for open drawer */}
      {activeDrawer !== "none" && (
        <div
          role="presentation"
          data-testid="cook_mode.drawer_backdrop"
          className={styles.drawerBackdrop}
          onClick={(): void => setActiveDrawer("none")}
          onKeyDown={(e): void => {
            if (e.key === "Escape") setActiveDrawer("none");
          }}
          aria-hidden="true"
        />
      )}

      {/* Ingredients Drawer */}
      {activeDrawer === "ingredients" && (
        <div className={styles.drawer}>
          <div className={styles.drawerHeader}>
            <h3 className={styles.drawerTitle}>
              Ingredients ({multiplier}x Scale)
            </h3>
            <IconButton
              variant="ghost"
              size="sm"
              icon={<XIcon width={18} height={18} />}
              aria-label="Close ingredients"
              onClick={(): void => setActiveDrawer("none")}
            />
          </div>

          <div className={styles.drawerBody}>
            {recipe.ingredientGroups.map((group, gIdx: number): ReactElement => (
              <div key={gIdx} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {group.heading && (
                  <span style={{ fontSize: "0.75rem", textTransform: "uppercase", fontWeight: 700, color: "var(--muted)" }}>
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
                          onChange={(): void =>
                            setCheckedIngredients((prev: Record<string, boolean>): Record<string, boolean> => ({
                              ...prev,
                              [item.id]: !prev[item.id]
                            }))
                          }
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

      {/* Steps Overview Drawer */}
      {activeDrawer === "steps" && (
        <div className={styles.drawer}>
          <div className={styles.drawerHeader}>
            <h3 className={styles.drawerTitle}>
              Steps Overview
            </h3>
            <IconButton
              variant="ghost"
              size="sm"
              icon={<XIcon width={18} height={18} />}
              aria-label="Close steps overview"
              onClick={(): void => setActiveDrawer("none")}
            />
          </div>

          <div className={styles.drawerBody}>
            {allSteps.map((step: Step, idx: number): ReactElement => {
              const isCurrent = idx === currentStepIndex;
              const isDone = Boolean(completedSteps[idx]);

              return (
                <div key={step.id || idx} role="button" tabIndex={0} data-testid="cook_mode.step_row" onClick={(): void => {
                    setCurrentStepIndex(idx);
                    setActiveDrawer("none");
                  }}
                  onKeyDown={(e): void => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setCurrentStepIndex(idx);
                      setActiveDrawer("none");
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
                    onChange={(): void => toggleStepCompleted(idx)}
                    style={{ marginTop: 3, cursor: "pointer" }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "0.75rem", fontWeight: 700, color: isCurrent ? "var(--accent)" : "var(--muted)", textTransform: "uppercase" }}>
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

      {/* Timers Drawer */}
      {activeDrawer === "timers" && (
        <div className={styles.drawer}>
          <div className={styles.drawerHeader}>
            <h3 className={styles.drawerTitle}>Active & Custom Timers</h3>
            <IconButton
              variant="ghost"
              size="sm"
              icon={<XIcon width={18} height={18} />}
              aria-label="Close timers"
              onClick={(): void => setActiveDrawer("none")}
            />
          </div>

          <div className={styles.drawerBody}>
            <Button
              type="button"
              data-testid="cook_mode.add_timer_btn"
              variant="primary"
              icon={<PlusIcon width={16} height={16} />}
              onClick={(): void => setShowCustomTimerModal(true)}
            >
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
                      onClick={(): void => removeTimer(timer.id)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Custom Timer Dialog */}
      {showCustomTimerModal && (
        <Dialog
          isOpen
          title="New Countdown Timer"
          onClose={(): void => setShowCustomTimerModal(false)}
          maxWidth={380}
          footer={
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, width: "100%" }}>
              <Button
                type="button"
                data-testid="cook_mode.timer_cancel_btn"
                variant="secondary"
                onClick={(): void => setShowCustomTimerModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                data-testid="cook_mode.timer_start_btn"
                variant="primary"
                onClick={handleStartCustomTimer}
              >
                Start Timer
              </Button>
            </div>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)", marginBottom: 4 }}>
                LABEL
              </label>
              <input
                type="text"
                data-testid="cook_mode.timer_label_input"
                aria-label="Countdown timer label"
                value={customTimerLabel}
                onChange={(e: ChangeEvent<HTMLInputElement>): void => setCustomTimerLabel(e.target.value)}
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
                  MINUTES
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
                    setCustomTimerMinutes(Math.max(0, parseInt(e.target.value, 10) || 0))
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
                  SECONDS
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
                    setCustomTimerSeconds(Math.max(0, parseInt(e.target.value, 10) || 0))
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
    </div>
  );
};
