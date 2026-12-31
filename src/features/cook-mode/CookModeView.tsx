import { useState, useEffect, useLayoutEffect, useMemo, useRef, type FC, type ReactElement, type FormEvent } from "react";
import type { Recipe, Step } from "../../domain/recipe/types";
import { detectTimersInText, formatTimerCountdown, type DetectedTimer } from "../../domain/recipe/timerDetector";
import { ClockIcon, XIcon, CheckIcon, BookOpenIcon, ListIcon } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { RichText } from "../../ui/RichText";
import { CookModeDrawers, type ActiveDrawer, type ActiveTimer } from "./CookModeDrawers";
import styles from "./CookModeView.module.css";

export interface CookModeViewProps {
  recipe: Recipe;
  multiplier: number;
  onClose: () => void;
}

export const CookModeView: FC<CookModeViewProps> = ({ recipe, multiplier, onClose }): ReactElement => {
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [activeTimers, setActiveTimers] = useState<ActiveTimer[]>([]);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>("none");
  const [showCustomTimerModal, setShowCustomTimerModal] = useState<boolean>(false);
  const [customTimerMinutes, setCustomTimerMinutes] = useState<number>(5);
  const [customTimerSeconds, setCustomTimerSeconds] = useState<number>(0);
  const [customTimerLabel, setCustomTimerLabel] = useState<string>("Custom");
  const [checkedIngredients, setCheckedIngredients] = useState<Record<string, boolean>>({});
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({});
  const overlayRef = useRef<HTMLDivElement>(null);

  useLayoutEffect((): void => {
    overlayRef.current?.focus();
  }, []);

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
      setActiveTimers((prev: ActiveTimer[]): ActiveTimer[] =>
        prev.map((timer: ActiveTimer): ActiveTimer => {
          if (timer.remainingSeconds <= 1) {
            playTimerChime();
            return { ...timer, remainingSeconds: 0 };
          }
          return { ...timer, remainingSeconds: timer.remainingSeconds - 1 };
        })
      );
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
    setActiveTimers((prev: ActiveTimer[]): ActiveTimer[] => prev.filter((t: ActiveTimer): boolean => t.id !== id));
  };

  const toggleStepCompleted = (index: number): void => {
    setCompletedSteps((prev: Record<number, boolean>): Record<number, boolean> => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || showCustomTimerModal) return;
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]");
      if (typing && e.key !== "Escape") return;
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
        if (currentStepIndex > 0) setCurrentStepIndex((prev: number): number => prev - 1);
      } else if (e.key === "Escape") {
        if (activeDrawer !== "none") setActiveDrawer("none");
        else onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentStepIndex, allSteps.length, activeDrawer, onClose, showCustomTimerModal]);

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
    if (currentStepIndex > 0) setCurrentStepIndex((prev: number): number => prev - 1);
  };

  return (
    <div ref={overlayRef} className={`${styles.cookModeOverlay} ui-focus-scrim`} role="dialog" aria-modal="true" aria-label="Cook mode" tabIndex={-1}>
      <div className={styles.progressBar}>
        <div className={styles.progressFill} style={{ width: `${progressPercent}%` }} />
      </div>

      <header className={styles.topBar}>
        <IconButton variant="ghost" size="md" icon={<XIcon width={20} height={20} />} aria-label="Exit Cook Mode" onClick={onClose} />

        <div className={styles.topBarTitleArea}>
          <h2 className={styles.topBarTitle}>{recipe.title}</h2>
          <span className={styles.topBarSubtitle}>
            {multiplier !== 1 ? `Scale ${multiplier}x` : "Cook mode"}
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
            {activeTimers.length > 0 ? <span>({activeTimers.length})</span> : null}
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
            <span>({allSteps.length > 0 ? currentStepIndex + 1 : 0}/{allSteps.length})</span>
            <span className={styles.actionLabel}>Steps</span>
          </Button>
        </div>
      </header>

      <div className={styles.mainArea}>
        <div className={styles.stepContent}>
          <div className={styles.stepNumber} aria-live="polite">
            {currentStep ? `Step ${currentStepIndex + 1} of ${allSteps.length}` : "This recipe has no directions yet."}
          </div>

          {currentStep && (
            <div className={styles.stepText}>
              <RichText content={currentStep.text} />
            </div>
          )}

          {currentStep?.note && <div className={styles.stepNote}>Note: {currentStep.note}</div>}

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
                  Start {dt.label} ({formatTimerCountdown(dt.seconds)})
                </Button>
              ))}
            </div>
          )}

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center", marginTop: "var(--space-3)", alignItems: "center" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--muted)", marginRight: 4 }}>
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
                  minHeight: "var(--px-44)",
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
              <span style={{ fontFamily: "var(--font-mono)" }}>{formatTimerCountdown(timer.remainingSeconds)}</span>
              <IconButton variant="ghost" size="sm" icon={<XIcon width={12} height={12} />} aria-label={`Close ${timer.label} timer`} onClick={(): void => removeTimer(timer.id)} />
            </div>
          ))}
        </div>
      )}

      <footer className={styles.bottomBar}>
        <Button type="button" data-testid="cook_mode.prev_step_btn" variant="secondary" size="lg" onClick={handlePrevStep} disabled={currentStepIndex === 0}>
          Previous
        </Button>

        <Button type="button" data-testid="cook_mode.next_step_btn" variant="primary" size="lg" onClick={handleNextStep}>
          {allSteps.length === 0 ? "Close" : currentStepIndex >= allSteps.length - 1 ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <CheckIcon width={18} height={18} />
              Complete Cook Session
            </span>
          ) : (
            "Next Step"
          )}
        </Button>
      </footer>

      <CookModeDrawers
        recipe={recipe}
        multiplier={multiplier}
        activeDrawer={activeDrawer}
        onCloseDrawer={(): void => setActiveDrawer("none")}
        checkedIngredients={checkedIngredients}
        onToggleIngredient={(id): void =>
          setCheckedIngredients((prev): Record<string, boolean> => ({ ...prev, [id]: !prev[id] }))
        }
        allSteps={allSteps}
        currentStepIndex={currentStepIndex}
        completedSteps={completedSteps}
        onSelectStep={(idx): void => {
          setCurrentStepIndex(idx);
          setActiveDrawer("none");
        }}
        onToggleStepCompleted={toggleStepCompleted}
        activeTimers={activeTimers}
        onRemoveTimer={removeTimer}
        onOpenCustomTimer={(): void => setShowCustomTimerModal(true)}
        showCustomTimerModal={showCustomTimerModal}
        onCloseCustomTimerModal={(): void => setShowCustomTimerModal(false)}
        customTimerLabel={customTimerLabel}
        onChangeCustomTimerLabel={setCustomTimerLabel}
        customTimerMinutes={customTimerMinutes}
        onChangeCustomTimerMinutes={setCustomTimerMinutes}
        customTimerSeconds={customTimerSeconds}
        onChangeCustomTimerSeconds={setCustomTimerSeconds}
        onSubmitCustomTimer={handleStartCustomTimer}
      />
    </div>
  );
};
