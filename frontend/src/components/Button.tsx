import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { Link, type LinkProps } from "react-router";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

interface StyleProps {
  variant?: ButtonVariant;
  size?: "normal" | "small";
  /** A square button holding only an icon. Give it a `label` for screen readers. */
  iconOnly?: boolean;
}

export function buttonClass({ variant = "secondary", size = "normal", iconOnly = false }: StyleProps, extra?: string) {
  return [styles.button, styles[variant], size === "small" && styles.small, iconOnly && styles.icon, extra]
    .filter(Boolean)
    .join(" ");
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, StyleProps {
  label?: string;
  children?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}

export function Button({ variant, size, iconOnly, label, className, children, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass({ variant, size, iconOnly }, className)}
      aria-label={iconOnly ? label : rest["aria-label"]}
      title={iconOnly ? label : rest.title}
      {...rest}
    >
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, className, ...rest }: LinkProps & StyleProps) {
  return <Link className={buttonClass({ variant, size }, className)} {...rest} />;
}
