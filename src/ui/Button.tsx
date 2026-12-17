import { forwardRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactElement, type ReactNode } from "react";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  children?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "secondary",
    size = "md",
    icon,
    children,
    className = "",
    type = "button",
    onClick,
    ...rest
  },
  ref
): ReactElement {
  const [pulsing, setPulsing] = useState<boolean>(false);
  const sizeClass = size === "sm" ? styles.sizeSm : size === "lg" ? styles.sizeLg : styles.sizeMd;
  const variantClass = styles[variant];

  const handleClick = (ev: MouseEvent<HTMLButtonElement>): void => {
    setPulsing(true);
    window.setTimeout((): void => setPulsing(false), 240);
    onClick?.(ev);
  };

  return (
    <button
      ref={ref}
      type={type}
      data-testid="ui.button"
      data-frequency="frequent"
      data-pulse={pulsing ? "true" : undefined}
      onClick={handleClick}
      className={`${styles.button} ${variantClass} ${sizeClass} ${pulsing ? "ui-pulse-confirm" : ""} ${className}`.trim()}
      {...rest}
    >
      {icon}
      {children !== undefined && <span>{children}</span>}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    variant = "ghost",
    size = "md",
    icon,
    className = "",
    type = "button",
    ...rest
  },
  ref
): ReactElement {
  const sizeClass = size === "sm" ? styles.sizeSm : size === "lg" ? styles.sizeLg : styles.sizeMd;
  const variantClass = styles[variant];

  return (
    <button
      ref={ref}
      type={type}
      data-testid="ui.icon_button"
      className={`${styles.button} ${styles.iconOnly} ${variantClass} ${sizeClass} ${className}`.trim()}
      {...rest}
    >
      {icon}
    </button>
  );
});
