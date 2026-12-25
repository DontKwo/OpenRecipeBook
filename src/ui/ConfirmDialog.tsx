import { type ReactElement, type ReactNode } from "react";
import { Dialog } from "./Dialog";
import { Button } from "./Button";

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDanger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  isDanger = false,
  onConfirm,
  onCancel,
  children
}: ConfirmDialogProps): ReactElement | null {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onCancel}
      title={title}
      maxWidth={420}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            data-testid="confirm_dialog.cancel_btn"
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={isDanger ? "danger" : "primary"}
            data-testid="confirm_dialog.confirm_btn"
            onClick={(): void => {
              onConfirm();
              onCancel();
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message ? (
        <p style={{ margin: 0, color: "var(--muted)", lineHeight: 1.5 }}>
          {message}
        </p>
      ) : null}
      {children}
    </Dialog>
  );
}
