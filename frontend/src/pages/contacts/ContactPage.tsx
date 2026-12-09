import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useContact } from "../../api/hooks";
import { StageBadge, StatusBadge } from "../../components/Badges";
import { Button } from "../../components/Button";
import { useDeleteFlow } from "../../components/DeleteFlow";
import { OpenFollowUps } from "../../components/FollowUps";
import { PageHeader } from "../../components/layout/PageHeader";
import { LoadError, Loading } from "../../components/LoadState";
import { Money } from "../../components/Money";
import { Panel } from "../../components/Panel";
import styles from "../../components/Record.module.css";
import { Timeline } from "../../components/Timeline";
import { formatTimestampDate } from "../../lib/format";
import { DealForm } from "../deals/DealForm";
import { ContactForm } from "./ContactForm";

const BACK = { to: "/contacts", label: "Contacts" };

export function ContactPage() {
  const id = Number(useParams().id);
  const contact = useContact(id);
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [addDeal, setAddDeal] = useState(false);
  const deleteFlow = useDeleteFlow("contact", () => navigate("/contacts"));

  if (contact.isPending) return <><PageHeader title="Contact" back={BACK} /><Loading what="the contact" /></>;
  if (contact.isError) return <><PageHeader title="Contact" back={BACK} /><LoadError error={contact.error} back={{ to: "/contacts", label: "Go to contacts" }} /></>;
  const c = contact.data;
  const none = <span className={styles.none}>–</span>;

  return (
    <>
      <PageHeader title={c.name} eyebrow={[c.job_title, c.organization_name].filter(Boolean).join(", ") || "Contact"} back={BACK} />
      <div className={styles.columns}>
        <div className={styles.side}>
          <Panel
            title="Details"
            action={
              <div className={styles.headActions}>
                <Button size="small" onClick={() => setEditOpen(true)}>
                  <Pencil size={14} aria-hidden="true" />
                  Edit
                </Button>
                <Button size="small" variant="ghost" onClick={() => deleteFlow.ask(c)}>
                  <Trash2 size={14} aria-hidden="true" />
                  Delete
                </Button>
              </div>
            }
          >
            <dl className={styles.details}>
              <div>
                <dt>Status</dt>
                <dd>
                  <StatusBadge status={c.status} />
                </dd>
              </div>
              <div>
                <dt>Organization</dt>
                <dd>{c.organization_id ? <Link to={`/organizations/${c.organization_id}`}>{c.organization_name}</Link> : none}</dd>
              </div>
              <div>
                <dt>Job title</dt>
                <dd>{c.job_title ?? none}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : none}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd className="mono">{c.phone ? <a href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a> : none}</dd>
              </div>
              <div>
                <dt>Last activity</dt>
                <dd className="mono">{c.last_activity_at ? formatTimestampDate(c.last_activity_at) : "–"}</dd>
              </div>
            </dl>
          </Panel>
        </div>
        <div className={styles.stack}>
          <Panel
            title={`Deals (${c.deals.length})`}
            subtitle="Where they're the main contact"
            action={
              <Button size="small" variant="ghost" onClick={() => setAddDeal(true)}>
                <Plus size={14} aria-hidden="true" />
                Add deal
              </Button>
            }
          >
            {c.deals.length === 0 ? (
              <p className="muted">No deals yet.</p>
            ) : (
              <ul className={styles.linkList}>
                {c.deals.map((d) => (
                  <li key={d.id}>
                    <span className={styles.linkMain}>
                      <Link to={`/deals/${d.id}`}>{d.name}</Link>
                      {d.organization_name && <span className={styles.linkSub}>{d.organization_name}</span>}
                    </span>
                    <span className={styles.linkSide}>
                      <Money value={d.value} />
                      <StageBadge stage={d.stage} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <OpenFollowUps items={c.open_follow_ups} links="deal" />
          <Timeline kind="contact" id={c.id} logOn={{ contactId: c.id, contactDeals: c.deals }} />
        </div>
      </div>
      <ContactForm open={editOpen} onOpenChange={setEditOpen} contact={c} />
      <DealForm open={addDeal} onOpenChange={setAddDeal} contactId={c.id} organizationId={c.organization_id} />
      {deleteFlow.dialog}
    </>
  );
}
