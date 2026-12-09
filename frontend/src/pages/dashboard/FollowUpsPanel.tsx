// Follow-ups (DASH-7, ACT-5): overdue first, then coming up in the next 7 days, each with a Done checkbox.
import type { Dashboard } from "../../api/types";
import { CountBadge } from "../../components/Badges";
import { FollowUpRow } from "../../components/FollowUps";
import { Panel } from "../../components/Panel";
import timelineStyles from "../../components/Timeline.module.css";
import styles from "./Dashboard.module.css";

export function FollowUpsPanel({ data }: { data: Dashboard }) {
  const { overdue, coming_up: comingUp } = data.follow_ups;
  return (
    <Panel title="Follow-ups" id="dashboard-follow-ups">
      <section aria-labelledby="overdue-heading" data-testid="overdue">
        <h3 className={styles.groupTitle} id="overdue-heading">
          Overdue <CountBadge count={overdue.length} alert={overdue.length > 0} />
        </h3>
        {overdue.length === 0 ? (
          <p className={styles.quiet}>Nothing overdue.</p>
        ) : (
          <ul className={timelineStyles.fuList}>
            {overdue.map((item) => (
              <FollowUpRow key={item.id} item={item} today={data.today} links="one" />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="coming-up-heading" data-testid="coming-up">
        <h3 className={styles.groupTitle} id="coming-up-heading">
          Coming up <CountBadge count={comingUp.length} />
        </h3>
        {comingUp.length === 0 ? (
          <p className={styles.quiet}>Nothing in the next 7 days.</p>
        ) : (
          <ul className={timelineStyles.fuList}>
            {comingUp.map((item) => (
              <FollowUpRow key={item.id} item={item} today={data.today} links="one" />
            ))}
          </ul>
        )}
      </section>
    </Panel>
  );
}
