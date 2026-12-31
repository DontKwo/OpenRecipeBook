import { useCallback, useRef, useState } from "react";

export interface PulseConfirmState {
  pulsing: boolean;
  triggerPulse: () => void;
}

export function usePulseConfirm(durationMs: number = 280): PulseConfirmState {
  const [pulsing, setPulsing] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  const triggerPulse = useCallback((): void => {
    setPulsing(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout((): void => {
      setPulsing(false);
    }, durationMs);
  }, [durationMs]);

  return { pulsing, triggerPulse };
}
