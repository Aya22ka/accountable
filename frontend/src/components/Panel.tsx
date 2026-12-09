import { useId, type ReactNode } from "react";
import styles from "./Panel.module.css";

interface PanelProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  /** No padding, for tables that run to the panel's edge. */
  flush?: boolean;
  id?: string;
  as?: "section" | "div";
}

export function Panel({ title, subtitle, action, children, className, flush, as = "section", id }: PanelProps) {
  const Tag = as;
  const autoId = useId();
  const headingId = id ? `${id}-title` : autoId;
  return (
    <Tag
      className={[styles.panel, flush && styles.flush, className].filter(Boolean).join(" ")}
      aria-labelledby={title && Tag === "section" ? headingId : undefined}
      id={id}
    >
      {(title || action) && (
        <div className={styles.head}>
          <div>
            {title && (
              <h2 className={styles.title} id={headingId}>
                {title}
              </h2>
            )}
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </Tag>
  );
}
