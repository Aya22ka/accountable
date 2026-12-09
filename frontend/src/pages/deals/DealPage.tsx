import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { errorMessage } from "../../api/client";
import { useDeal, useUpdateDeal } from "../../api/hooks";
import { LateBadge } from "../../components/Badges";
import { Button } from "../../components/Button";
import { useDeleteFlow } from "../../components/DeleteFlow";
import { Field, SelectField } from "../../components/Fields";
import { OpenFollowUps } from "../../components/FollowUps";
import { PageHeader } from "../../components/layout/PageHeader";
import { LoadError, Loading } from "../../components/LoadState";
import { Money } from "../../components/Money";
import { Panel } from "../../components/Panel";
import styles from "../../components/Record.module.css";
import { Timeline } from "../../components/Timeline";
import { useToast } from "../../components/Toasts";
import { formatDate, formatPercent, formatTimestampDate } from "../../lib/format";
import { STAGE_LABELS, STAGES, type Stage } from "../../lib/stages";
import { DealForm } from "./DealForm";

const BACK = { to: "/deals", label: "Deals" };
const STAGE_OPTIONS = STAGES.map((s) => ({ value: s, label: STAGE_LABELS[s] }));

export function DealPage() {
  const id = Number(useParams().id);
  const deal = useDeal(id);
  const update = useUpdateDeal();
  const toast = useToast();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const deleteFlow = useDeleteFlow("deal", () => navigate("/deals"));

  if (deal.isPending) return <><PageHeader title="Deal" back={BACK} /><Loading what="the deal" /></>;
  if (deal.isError) return <><PageHeader title="Deal" back={BACK} /><LoadError error={deal.error} back={{ to: "/deals", label: "Go to deals" }} /></>;
  const d = deal.data;
  const none = <span className={styles.none}>–</span>;

  function changeStage(stage: Stage) {
    if (stage === d.stage) return;
    update.mutate(
      { id: d.id, stage },
      {
        onSuccess: () => toast.success(`Moved to ${STAGE_LABELS[stage]}`),
        onError: (error) => toast.error(`The stage wasn't changed. ${errorMessage(error)}`),
      },
    );
  }

  return (
    <>
      <PageHeader title={d.name} eyebrow={d.organization_name ?? "Deal"} back={BACK} />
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
                <Button size="small" variant="ghost" onClick={() => deleteFlow.ask(d)}>
                  <Trash2 size={14} aria-hidden="true" />
                  Delete
                </Button>
              </div>
            }
          >
            <Field label="Stage" className={styles.stageRow}>
              {(control) => <SelectField {...control} value={d.stage} onChange={changeStage} options={STAGE_OPTIONS} />}
            </Field>
            <dl className={styles.details} style={{ marginTop: 14 }}>
              <div>
                <dt>Expected revenue</dt>
                <dd className={styles.figure}>
                  <Money value={d.expected_revenue} />
                </dd>
              </div>
              <div>
                <dt>Value</dt>
                <dd>
                  <Money value={d.value} />
                </dd>
              </div>
              <div>
                <dt>Probability of close</dt>
                <dd className="mono">{formatPercent(d.probability)}</dd>
              </div>
              <div>
                <dt>{d.stage === "won" || d.stage === "lost" ? "Closed" : "Expected close"}</dt>
                <dd style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className="mono">{formatDate(d.close_date)}</span>
                  {d.late && <LateBadge />}
                </dd>
              </div>
              <div>
                <dt>Organization</dt>
                <dd>{d.organization_id ? <Link to={`/organizations/${d.organization_id}`}>{d.organization_name}</Link> : none}</dd>
              </div>
              <div>
                <dt>Main contact</dt>
                <dd>{d.contact_id ? <Link to={`/contacts/${d.contact_id}`}>{d.contact_name}</Link> : none}</dd>
              </div>
              <div>
                <dt>Last activity</dt>
                <dd className="mono">{d.last_activity_at ? formatTimestampDate(d.last_activity_at) : "–"}</dd>
              </div>
            </dl>
          </Panel>
        </div>
        <div className={styles.stack}>
          <OpenFollowUps items={d.open_follow_ups} links="contact" />
          <Timeline kind="deal" id={d.id} logOn={{ dealId: d.id }} />
        </div>
      </div>
      <DealForm open={editOpen} onOpenChange={setEditOpen} deal={d} />
      {deleteFlow.dialog}
    </>
  );
}
