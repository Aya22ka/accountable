// Follow-up rows with a Done checkbox (ACT-5, ACT-7, DASH-7), and the "Open follow-ups" panel.
import * as Checkbox from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";
import { Link } from "react-router";
import { errorMessage } from "../api/client";
import { useSetDone, useToday } from "../api/hooks";
import type { FollowUp } from "../api/types";
import { formatFollowUp } from "../lib/format";
import { ActivityIcon } from "./ActivityIcon";
import { OverdueBadge } from "./Badges";
import { Panel } from "./Panel";
import styles from "./Timeline.module.css";
import { useToast } from "./Toasts";

interface FollowUpRowProps {
  item: FollowUp;
  today: string | undefined;
  /** Which links to show: the contact, the deal, both, or one (the deal, or else the contact). */
  links?: "contact" | "deal" | "both" | "one";
  showOverdueBadge?: boolean;
}

export function FollowUpRow({ item, today, links = "both", showOverdueBadge = false }: FollowUpRowProps) {
  const setDone = useSetDone();
  const toast = useToast();
  const label = `Mark "${item.text}" done`;
  const showContact = (links === "contact" || links === "both" || (links === "one" && !item.deal_id)) && item.contact_id;
  const showDeal = (links === "deal" || links === "both" || links === "one") && item.deal_id;
  return (
    <li className={styles.fu} data-testid="follow-up">
      <Checkbox.Root
        className={styles.checkbox}
        checked={setDone.isPending}
        aria-label={label}
        title={label}
        disabled={setDone.isPending}
        onCheckedChange={(checked) =>
          setDone.mutate(
            { id: item.id, done: checked === true },
            {
              onSuccess: () => toast.success("Follow-up done"),
              onError: (error) => toast.error(`The follow-up wasn't marked done. ${errorMessage(error)}`),
            },
          )
        }
      >
        <Checkbox.Indicator>
          <Check size={13} strokeWidth={3} aria-hidden="true" />
        </Checkbox.Indicator>
      </Checkbox.Root>
      <ActivityIcon kind={item.kind} size={14} />
      <div className={styles.fuText}>
        <div>{item.text}</div>
        <div className={styles.fuLinks}>
          {showDeal && <Link to={`/deals/${item.deal_id}`}>{item.deal_name}</Link>}
          {showContact && <Link to={`/contacts/${item.contact_id}`}>{item.contact_name}</Link>}
        </div>
      </div>
      {showOverdueBadge && item.overdue && <OverdueBadge />}
      <span className={`${styles.due} ${item.overdue ? styles.dueLate : ""}`}>
        {item.follow_up_date && today ? formatFollowUp(item.follow_up_date, today) : ""}
      </span>
    </li>
  );
}

/** The "Open follow-ups" panel on record pages (ACT-7): every open follow-up, soonest first. */
export function OpenFollowUps({ items, links }: { items: FollowUp[]; links?: "contact" | "deal" | "both" }) {
  const today = useToday();
  return (
    <Panel title="Open follow-ups" id="open-follow-ups">
      {items.length === 0 ? (
        <p className={styles.empty}>No open follow-ups</p>
      ) : (
        <ul className={styles.fuList}>
          {items.map((item) => (
            <FollowUpRow key={item.id} item={item} today={today.data} links={links} showOverdueBadge />
          ))}
        </ul>
      )}
    </Panel>
  );
}
