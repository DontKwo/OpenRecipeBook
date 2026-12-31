import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type MouseEvent,
  type FocusEvent
} from "react";
import { createPortal } from "react-dom";
import { IconButton } from "./Button";
import { CloseIcon } from "./icons";
import styles from "./Dialog.module.css";

export interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: number | string;
  ariaLabel?: string;
}

export function Dialog({
  isOpen,
  onClose,
  title,
  children,
  footer,
  maxWidth,
  ariaLabel
}: DialogProps): ReactElement | null {
  const [isMobile, setIsMobile] = useState<boolean>(() => window.innerWidth < 640);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handleResize = (): void => {
      setIsMobile(window.innerWidth < 640);
    };
    window.addEventListener("resize", handleResize);
    return (): void => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent): void => {
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      if (e.defaultPrevented || dialogs[dialogs.length - 1] !== containerRef.current ||
        document.querySelector('[role="menu"]')) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Tab" && containerRef.current) {
        const focusables = Array.from(
          containerRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el: HTMLElement): boolean => !el.matches(":disabled") && el.getClientRects().length > 0);

        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return (): void => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    const container = containerRef.current;
    if (!isOpen || !container) return;
    if (!container.contains(document.activeElement)) {
      container.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    }
    return (): void => {
      if (document.activeElement === document.body || container.contains(document.activeElement)) {
        openerRef.current?.focus({ preventScroll: true });
      }
      openerRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleBackdropClick = (e: MouseEvent<HTMLDivElement>): void => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const dialogContent = (
    <div
      ref={containerRef}
      onFocusCapture={(event: FocusEvent<HTMLDivElement>): void => {
        if (!openerRef.current && event.currentTarget.contains(event.target) &&
          event.relatedTarget instanceof HTMLElement && !event.currentTarget.contains(event.relatedTarget)) {
          openerRef.current = event.relatedTarget;
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === "string" ? title : ariaLabel || "Dialog"}
      className={`${isMobile ? styles.sheetMobile : styles.dialogDesktop} ui-mask-reveal`}
      style={!isMobile && maxWidth ? { maxWidth } : undefined}
    >
      {isMobile && <div className={styles.sheetHandle} />}
      <div className={styles.header}>
        <div className={styles.title}>{title}</div>
        <IconButton
          size="sm"
          variant="ghost"
          icon={<CloseIcon />}
          aria-label="Close dialog"
          onClick={onClose}
        />
      </div>
      <div className={styles.content}>{children}</div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </div>
  );

  return createPortal(
    <div
      role="presentation"
      data-testid="dialog.backdrop"
      className={`${styles.backdrop} ui-focus-scrim`}
      onClick={handleBackdropClick}
    >
      {dialogContent}
    </div>,
    document.body
  );
}
