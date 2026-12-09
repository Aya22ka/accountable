import { Building2, CircleDollarSign, LayoutGrid, SquareKanban, Users } from "lucide-react";
import { Link, NavLink } from "react-router";
import styles from "./Layout.module.css";

const SECTIONS = [
  { to: "/", label: "Dashboard", Icon: LayoutGrid, end: true },
  { to: "/pipeline", label: "Pipeline", Icon: SquareKanban, end: false },
  { to: "/deals", label: "Deals", Icon: CircleDollarSign, end: false },
  { to: "/contacts", label: "Contacts", Icon: Users, end: false },
  { to: "/organizations", label: "Organizations", Icon: Building2, end: false },
];

export function Sidebar() {
  return (
    <aside className={styles.sidebar}>
      <Link to="/" className={styles.brand} aria-label="Accountable, go to the dashboard">
        <span className={styles.mark} aria-hidden="true">
          A
        </span>
        <span>
          <span className={styles.word} style={{ display: "block" }}>
            Accountable
          </span>
          <span className={styles.tagline}>Sales, kept in order</span>
        </span>
      </Link>
      <nav aria-label="Sections" className={styles.nav}>
        {SECTIONS.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={styles.navLink}>
            <Icon size={18} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
