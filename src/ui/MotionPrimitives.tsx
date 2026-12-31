import type { ReactElement, ReactNode } from "react";
export { usePulseConfirm, type PulseConfirmState } from "./usePulseConfirm";

export interface ExpandMorphProps {
  open: boolean;
  children: ReactNode;
  className?: string;
}

export function ExpandMorph({ open, children, className }: ExpandMorphProps): ReactElement | null {
  if (!open) return null;
  return (
    <div
      className={className}
      style={{ animation: "orbExpandMorph var(--motion-occasional, 170ms) ease-out" }}
    >
      {children}
    </div>
  );
}

export interface IconCrossfadeProps {
  activeKey: string;
  children: ReactNode;
}

export function IconCrossfade({ activeKey, children }: IconCrossfadeProps): ReactElement {
  return (
    <span
      key={activeKey}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        animation: "orbIconCrossfade var(--motion-frequent, 85ms) ease-out"
      }}
    >
      {children}
    </span>
  );
}

export interface RubberBandScrollProps {
  children: ReactNode;
  className?: string;
}

export function RubberBandScroll({ children, className }: RubberBandScrollProps): ReactElement {
  return (
    <div
      className={className}
      style={{
        overscrollBehavior: "contain",
        WebkitOverflowScrolling: "touch"
      }}
    >
      {children}
    </div>
  );
}
