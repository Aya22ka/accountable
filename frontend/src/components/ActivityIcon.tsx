import { ArrowRight, Award, FileText, Mail, Phone } from "lucide-react";
import type { EntryKind } from "../api/types";
import styles from "./Timeline.module.css";

const ICONS = { call: Phone, email: Mail, note: FileText, stage_change: ArrowRight, became_customer: Award };
const NAMES: Record<EntryKind, string> = {
  call: "Call",
  email: "Email",
  note: "Note",
  stage_change: "Stage change",
  became_customer: "New customer",
};

/** The entry's type on an icon (ACT-6), with its name for screen readers. */
export function ActivityIcon({ kind, size = 15 }: { kind: EntryKind; size?: number }) {
  const Icon = ICONS[kind];
  return (
    <span className={`${styles.kind} ${styles[`k-${kind}`]}`} role="img" aria-label={NAMES[kind]}>
      <Icon size={size} aria-hidden="true" />
    </span>
  );
}
