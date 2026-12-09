// Recent activity (DASH-8): the latest 10 activities and automatic entries, each linking to its record.
import { Link } from "react-router";
import type { TimelineEntry } from "../../api/types";
import { ActivityIcon } from "../../components/ActivityIcon";
import { Panel } from "../../components/Panel";
import { formatAgo } from "../../lib/format";
import styles from "./Dashboard.module.css";

function RecordLink({ entry }: { entry: TimelineEntry }) {
  if (entry.kind === "became_customer" && entry.contact_id) {
    return <Link to={`/contacts/${entry.contact_id}`}>{entry.contact_name}</Link>;
  }
  if (entry.deal_id) return <Link to={`/deals/${entry.deal_id}`}>{entry.deal_name}</Link>;
  if (entry.contact_id) return <Link to={`/contacts/${entry.contact_id}`}>{entry.contact_name}</Link>;
  return null;
}

export function RecentActivity({ entries }: { entries: TimelineEntry[] }) {
  const now = new Date();
  return (
    <Panel title="Recent activity">
      {entries.length === 0 ? (
        <p className={styles.quiet}>Nothing yet. Activities you log will show here.</p>
      ) : (
        <ul className={styles.recent}>
          {entries.map((entry) => (
            <li key={entry.key} data-testid="recent-entry">
              <ActivityIcon kind={entry.kind} size={14} />
              <div className={styles.recentText}>
                <div>{entry.text}</div>
                <div className={styles.recentMeta}>
                  <RecordLink entry={entry} />
                  {(entry.deal_id || entry.contact_id) && " · "}
                  {formatAgo(entry.occurred_at, now)}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
