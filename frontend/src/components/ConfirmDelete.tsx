// The delete question (DEL-1): names the record and says exactly what happens to linked records.
// The counts come from the server's delete-impact endpoint, the same code as the delete. Focus starts on Cancel.
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useDeleteImpact, type RecordKind } from "../api/hooks";
import type { ContactDeleteImpact, DealDeleteImpact, OrganizationDeleteImpact } from "../api/types";
import { errorMessage } from "../api/client";
import { plural } from "../lib/format";
import { Button } from "./Button";
import styles from "./Dialog.module.css";

export function organizationConsequences(impact: OrganizationDeleteImpact): string[] {
  const { contacts_kept: c, deals_kept: d } = impact;
  if (c === 0 && d === 0) return ["It has no contacts or deals, so nothing else changes."];
  const parts = [c ? plural(c, "contact") : null, d ? plural(d, "deal") : null].filter(Boolean).join(" and ");
  return [`Its ${parts} will be kept and will no longer belong to an organization.`];
}

export function contactConsequences(impact: ContactDeleteImpact): string[] {
  const lines: string[] = [];
  if (impact.deals_kept) {
    lines.push(`Their ${plural(impact.deals_kept, "deal")} will be kept and will no longer have a main contact.`);
  }
  if (impact.activities_deleted) {
    lines.push(`${plural(impact.activities_deleted, "activity", "activities")} logged only on them will be deleted.`);
  }
  if (impact.activities_kept) {
    lines.push(
      `${plural(impact.activities_kept, "activity", "activities")} also linked to a deal will stay on the deal.`,
    );
  }
  if (impact.customer_entries_deleted) {
    lines.push(
      impact.customer_entries_deleted === 1
        ? `Their "Became a customer" entry will be deleted.`
        : `Their ${impact.customer_entries_deleted} "Became a customer" entries will be deleted.`,
    );
  }
  if (lines.length === 0) lines.push("They have no deals or activities, so nothing else changes.");
  return lines;
}

export function dealConsequences(impact: DealDeleteImpact): string[] {
  const lines: string[] = [];
  const gone = [
    impact.stage_entries_deleted ? plural(impact.stage_entries_deleted, "stage change") : null,
    impact.activities_deleted ? plural(impact.activities_deleted, "activity", "activities") : null,
  ].filter(Boolean);
  if (gone.length) lines.push(`Its ${gone.join(" and ")} will be deleted.`);
  if (impact.activities_kept) {
    lines.push(
      `${plural(impact.activities_kept, "activity", "activities")} also linked to a contact will stay on the contact.`,
    );
  }
  if (impact.customer_entries_kept) {
    lines.push(`The "Became a customer" entry it led to will stay on the contact's timeline.`);
  }
  if (lines.length === 0) lines.push("It has no activities or stage changes, so nothing else changes.");
  return lines;
}

function consequences(kind: RecordKind, impact: unknown): string[] {
  if (kind === "organization") return organizationConsequences(impact as OrganizationDeleteImpact);
  if (kind === "contact") return contactConsequences(impact as ContactDeleteImpact);
  return dealConsequences(impact as DealDeleteImpact);
}

interface ConfirmDeleteProps {
  kind: RecordKind;
  id: number;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  deleting?: boolean;
}

export function ConfirmDelete({ kind, id, name, open, onOpenChange, onConfirm, deleting }: ConfirmDeleteProps) {
  const impact = useDeleteImpact(kind, id, open);
  const lines = impact.data ? consequences(kind, impact.data) : [];
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={styles.overlay} />
        <AlertDialog.Content className={`${styles.content} ${styles.narrow}`}>
          <AlertDialog.Title className={styles.title}>Delete {name}?</AlertDialog.Title>
          <AlertDialog.Description asChild>
            <div>
              {impact.isPending && <p className={styles.description}>Checking what's linked to it…</p>}
              {impact.isError && <p className={styles.formError}>{errorMessage(impact.error)}</p>}
              {impact.data && (
                <ul className={styles.consequences} data-testid="delete-consequences">
                  {lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
              <p className={styles.description} style={{ marginTop: 12 }}>
                This can't be undone.
              </p>
            </div>
          </AlertDialog.Description>
          <div className={styles.footer}>
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">Cancel</Button>
            </AlertDialog.Cancel>
            <Button variant="danger" onClick={onConfirm} disabled={deleting || !impact.data}>
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
