import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useOrganization } from "../../api/hooks";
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
import { formatCount, formatTimestampDate } from "../../lib/format";
import { ContactForm } from "../contacts/ContactForm";
import { DealForm } from "../deals/DealForm";
import { OrganizationForm } from "./OrganizationForm";

const BACK = { to: "/organizations", label: "Organizations" };

export function OrganizationPage() {
  const id = Number(useParams().id);
  const organization = useOrganization(id);
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [addContact, setAddContact] = useState(false);
  const [addDeal, setAddDeal] = useState(false);
  const deleteFlow = useDeleteFlow("organization", () => navigate("/organizations"));

  if (organization.isPending) return <><PageHeader title="Organization" back={BACK} /><Loading what="the organization" /></>;
  if (organization.isError) return <><PageHeader title="Organization" back={BACK} /><LoadError error={organization.error} back={{ to: "/organizations", label: "Go to organizations" }} /></>;
  const org = organization.data;

  return (
    <>
      <PageHeader title={org.name} eyebrow={org.industry ?? "Organization"} back={BACK} />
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
                <Button size="small" variant="ghost" onClick={() => deleteFlow.ask(org)}>
                  <Trash2 size={14} aria-hidden="true" />
                  Delete
                </Button>
              </div>
            }
          >
            <dl className={styles.details}>
              <div>
                <dt>Website</dt>
                <dd>
                  {org.website ? (
                    <a href={org.website} target="_blank" rel="noreferrer noopener">
                      {org.website.replace(/^https?:\/\//, "")} <ExternalLink size={12} aria-label="(opens in a new tab)" />
                    </a>
                  ) : (
                    <span className={styles.none}>–</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Industry</dt>
                <dd>{org.industry ?? <span className={styles.none}>–</span>}</dd>
              </div>
              <div>
                <dt>Open pipeline</dt>
                <dd>
                  <Money value={org.open_pipeline} /> <span className="muted">across {formatCount(org.open_deal_count)} open {org.open_deal_count === 1 ? "deal" : "deals"}</span>
                </dd>
              </div>
              <div>
                <dt>Last activity</dt>
                <dd className="mono">{org.last_activity_at ? formatTimestampDate(org.last_activity_at) : "–"}</dd>
              </div>
              <div>
                <dt>Notes</dt>
                <dd className={styles.notes}>{org.notes ?? <span className={styles.none}>–</span>}</dd>
              </div>
            </dl>
          </Panel>
        </div>
        <div className={styles.stack}>
          <div className={styles.twoPanels}>
            <Panel
              title={`Contacts (${org.contacts.length})`}
              action={
                <Button size="small" variant="ghost" onClick={() => setAddContact(true)}>
                  <Plus size={14} aria-hidden="true" />
                  Add contact
                </Button>
              }
            >
              {org.contacts.length === 0 ? (
                <p className="muted">No contacts yet.</p>
              ) : (
                <ul className={styles.linkList}>
                  {org.contacts.map((c) => (
                    <li key={c.id}>
                      <span className={styles.linkMain}>
                        <Link to={`/contacts/${c.id}`}>{c.name}</Link>
                        {c.job_title && <span className={styles.linkSub}>{c.job_title}</span>}
                      </span>
                      <StatusBadge status={c.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel
              title={`Deals (${org.deals.length})`}
              action={
                <Button size="small" variant="ghost" onClick={() => setAddDeal(true)}>
                  <Plus size={14} aria-hidden="true" />
                  Add deal
                </Button>
              }
            >
              {org.deals.length === 0 ? (
                <p className="muted">No deals yet.</p>
              ) : (
                <ul className={styles.linkList}>
                  {org.deals.map((d) => (
                    <li key={d.id}>
                      <span className={styles.linkMain}>
                        <Link to={`/deals/${d.id}`}>{d.name}</Link>
                        <span className={styles.linkSub}>
                          <Money value={d.value} />
                        </span>
                      </span>
                      <StageBadge stage={d.stage} />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
          <OpenFollowUps items={org.open_follow_ups} />
          <Timeline kind="organization" id={org.id} />
        </div>
      </div>
      <OrganizationForm open={editOpen} onOpenChange={setEditOpen} organization={org} />
      <ContactForm open={addContact} onOpenChange={setAddContact} organizationId={org.id} />
      <DealForm open={addDeal} onOpenChange={setAddDeal} organizationId={org.id} />
      {deleteFlow.dialog}
    </>
  );
}
