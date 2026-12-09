import { ChevronLeft } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router";
import styles from "./Layout.module.css";

interface PageHeaderProps {
  title: string;
  /** The short Instrument Serif line above the title. */
  eyebrow?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
}

export function PageHeader({ title, eyebrow, actions, back }: PageHeaderProps) {
  useEffect(() => {
    document.title = title === "Dashboard" ? "Accountable" : `${title} · Accountable`;
  }, [title]);
  return (
    <header className={styles.header}>
      <div>
        {back && (
          <Link to={back.to} className={styles.back}>
            <ChevronLeft size={15} aria-hidden="true" />
            {back.label}
          </Link>
        )}
        {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
        <h1>{title}</h1>
      </div>
      {actions && <div className={styles.headerActions}>{actions}</div>}
    </header>
  );
}
