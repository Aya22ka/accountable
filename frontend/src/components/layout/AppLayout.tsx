import { Outlet } from "react-router";
import { Sidebar } from "./Sidebar";
import styles from "./Layout.module.css";

export function AppLayout() {
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <div className={styles.app}>
        <Sidebar />
        <main id="main" tabIndex={-1} className={styles.main}>
          <Outlet />
        </main>
      </div>
    </>
  );
}
