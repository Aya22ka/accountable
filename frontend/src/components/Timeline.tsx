// A record's timeline (ACT-4, ACT-6): newest first, 25 at a time with "Show more".
// Activities can be edited and deleted; automatic entries can't (AUTO-3).
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { errorMessage } from "../api/client";
import { useDeleteActivity, useTimeline, useToday, type RecordKind } from "../api/hooks";
import type { Deal, TimelineEntry } from "../api/types";
import { formatDate, formatDateTime } from "../lib/format";
import { ActivityForm } from "./ActivityForm";
import { ActivityIcon } from "./ActivityIcon";
import { Button } from "./Button";
import { ConfirmDialog } from "./ConfirmDialog";
import { Panel } from "./Panel";
import menuStyles from "./Menu.module.css";
import styles from "./Timeline.module.css";
import { useToast } from "./Toasts";

interface TimelineProps {
  kind: RecordKind;
  id: number;
  /** Shows "Log activity" (contact and deal pages). */
  logOn?: { contactId?: number; dealId?: number; contactDeals?: Pick<Deal, "id" | "name">[] };
}

export function Timeline({ kind, id, logOn }: TimelineProps) {
  const timeline = useTimeline(kind, id);
  const [logging, setLogging] = useState(false);
  const [editing, setEditing] = useState<TimelineEntry | null>(null);
  const [deleting, setDeleting] = useState<TimelineEntry | null>(null);
  const remove = useDeleteActivity();
  const toast = useToast();
  const today = useToday();
  const entries = timeline.data?.pages.flatMap((p) => p.entries) ?? [];
  const total = timeline.data?.pages[0]?.total ?? 0;

  return (
    <Panel
      title="Timeline"
      id="timeline"
      subtitle={timeline.data ? `${total} ${total === 1 ? "entry" : "entries"}, newest first` : undefined}
      action={
        logOn && (
          <Button variant="primary" size="small" onClick={() => setLogging(true)}>
            <Plus size={15} aria-hidden="true" />
            Log activity
          </Button>
        )
      }
    >
      {timeline.isPending && <p className={styles.empty}>Loading the timeline…</p>}
      {timeline.isError && <p className={styles.empty} role="alert">{errorMessage(timeline.error)}</p>}
      {timeline.data && entries.length === 0 && <p className={styles.empty}>Nothing has happened yet.</p>}
      {entries.length > 0 && (
        <ol className={styles.list} aria-label="Timeline entries">
          {entries.map((entry) => (
            <TimelineItem
              key={entry.key}
              entry={entry}
              kind={kind}
              today={today.data}
              onEdit={() => setEditing(entry)}
              onDelete={() => setDeleting(entry)}
            />
          ))}
        </ol>
      )}
      {timeline.hasNextPage && (
        <Button
          variant="secondary"
          size="small"
          className={styles.more}
          onClick={() => timeline.fetchNextPage()}
          disabled={timeline.isFetchingNextPage}
          style={{ marginTop: 10 }}
        >
          {timeline.isFetchingNextPage ? "Loading…" : `Show more (${total - entries.length} more)`}
        </Button>
      )}

      {logOn && (
        <ActivityForm
          open={logging}
          onOpenChange={setLogging}
          contactId={logOn.contactId}
          dealId={logOn.dealId}
          contactDeals={logOn.contactDeals}
        />
      )}
      <ActivityForm open={!!editing} onOpenChange={(open) => !open && setEditing(null)} activity={editing} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this activity?"
        description={
          deleting
            ? `"${deleting.text}" will be deleted from every timeline it appears in. This can't be undone.`
            : ""
        }
        confirmLabel="Delete"
        busy={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success("Activity deleted");
              setDeleting(null);
            },
            onError: (error) => toast.error(errorMessage(error)),
          })
        }
      />
    </Panel>
  );
}

interface TimelineItemProps {
  entry: TimelineEntry;
  kind: RecordKind;
  today: string | undefined;
  onEdit: () => void;
  onDelete: () => void;
}

function TimelineItem({ entry, kind, today, onEdit, onDelete }: TimelineItemProps) {
  // Each entry says what else it belongs to: on an organization, its contact or deal;
  // on a contact, its deal; on a deal, its contact.
  const links: ReactNode[] = [];
  if (kind !== "deal" && entry.deal_id && entry.deal_name) {
    links.push(
      <Link key="deal" to={`/deals/${entry.deal_id}`}>
        {entry.deal_name}
      </Link>,
    );
  }
  if (kind !== "contact" && entry.contact_id && entry.contact_name) {
    links.push(
      <Link key="contact" to={`/contacts/${entry.contact_id}`}>
        {entry.contact_name}
      </Link>,
    );
  }
  const overdue = entry.follow_up_date && !entry.done && today && entry.follow_up_date < today;

  return (
    <li className={styles.entry} data-testid="timeline-entry">
      <ActivityIcon kind={entry.kind} />
      <div className={styles.body}>
        <p className={styles.text}>{entry.text}</p>
        <div className={styles.meta}>
          <time dateTime={entry.occurred_at} className="mono">
            {formatDateTime(entry.occurred_at)}
          </time>
          {links.length > 0 && <span className={styles.metaLinks}>{links.reduce<ReactNode[]>((all, link, i) => (i ? [...all, " · ", link] : [link]), [])}</span>}
          {entry.follow_up_date && (
            <span
              className={`${styles.followUp} ${entry.done ? styles.followUpDone : overdue ? styles.followUpOverdue : ""}`}
            >
              {entry.done && <Check size={12} strokeWidth={3} aria-hidden="true" />}
              Follow-up {formatDate(entry.follow_up_date)}
              {entry.done ? ", done" : overdue ? ", overdue" : ""}
            </span>
          )}
        </div>
      </div>
      {entry.editable && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="ghost" iconOnly size="small" label={`Actions for "${entry.text}"`}>
              <MoreHorizontal size={16} aria-hidden="true" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className={menuStyles.menu} align="end" sideOffset={4}>
              <DropdownMenu.Item className={menuStyles.menuItem} onSelect={onEdit}>
                <Pencil size={14} aria-hidden="true" />
                Edit
              </DropdownMenu.Item>
              <DropdownMenu.Item className={`${menuStyles.menuItem} ${menuStyles.menuDanger}`} onSelect={onDelete}>
                <Trash2 size={14} aria-hidden="true" />
                Delete
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
    </li>
  );
}
