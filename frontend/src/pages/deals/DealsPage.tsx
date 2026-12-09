import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useDeals } from "../../api/hooks";
import type { Deal } from "../../api/types";
import { LateBadge, StageBadge } from "../../components/Badges";
import { Button } from "../../components/Button";
import { DataTable, nameLinkClass, type Column } from "../../components/DataTable";
import { useDeleteFlow } from "../../components/DeleteFlow";
import { EmptyState } from "../../components/EmptyState";
import { PageHeader } from "../../components/layout/PageHeader";
import { LoadError, Loading } from "../../components/LoadState";
import recordStyles from "../../components/Record.module.css";
import { RowActions } from "../../components/RowActions";
import { formatDate, formatMoney, formatPercent, formatTimestampDate, plural } from "../../lib/format";
import { STAGE_LABELS, STAGES } from "../../lib/stages";
import { DealForm } from "./DealForm";

const dollars = (value: number) => formatMoney(value).replace(" USD", "");

export function CloseDateCell({ deal }: { deal: Pick<Deal, "close_date" | "late"> }) {
  return deal.late ? (
    <span className={recordStyles.lateCell}>
      <LateBadge />
      <span className={recordStyles.lateDate}>{formatDate(deal.close_date)}</span>
    </span>
  ) : (
    <>{formatDate(deal.close_date)}</>
  );
}

export function DealsPage() {
  const deals = useDeals();
  const navigate = useNavigate();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Deal | null>(null);
  const deleteFlow = useDeleteFlow("deal");

  const columns = useMemo<Column<Deal>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        value: (d) => d.name,
        searchable: true,
        cell: (d) => (
          <Link to={`/deals/${d.id}`} className={nameLinkClass}>
            {d.name}
          </Link>
        ),
      },
      {
        id: "organization",
        header: "Organization",
        value: (d) => d.organization_name,
        searchable: true,
        cell: (d) => (d.organization_id ? <Link to={`/organizations/${d.organization_id}`}>{d.organization_name}</Link> : "–"),
      },
      {
        id: "contact",
        header: "Main contact",
        value: (d) => d.contact_name,
        searchable: true,
        cell: (d) => (d.contact_id ? <Link to={`/contacts/${d.contact_id}`}>{d.contact_name}</Link> : "–"),
      },
      {
        id: "stage",
        header: "Stage",
        value: (d) => STAGES.indexOf(d.stage),
        search: (d) => STAGE_LABELS[d.stage],
        cell: (d) => <StageBadge stage={d.stage} />,
      },
      { id: "value", header: "Value (USD)", value: (d) => d.value, align: "right", mono: true, descFirst: true, cell: (d) => dollars(d.value) },
      { id: "probability", header: "Probability", value: (d) => d.probability, align: "right", mono: true, descFirst: true, cell: (d) => formatPercent(d.probability) },
      { id: "expected", header: "Expected (USD)", value: (d) => d.expected_revenue, align: "right", mono: true, descFirst: true, cell: (d) => dollars(d.expected_revenue) },
      { id: "close_date", header: "Close date", value: (d) => d.close_date, align: "right", mono: true, cell: (d) => <CloseDateCell deal={d} /> },
      {
        id: "last_activity",
        header: "Last activity",
        value: (d) => d.last_activity_at,
        align: "right",
        mono: true,
        descFirst: true,
        cell: (d) => (d.last_activity_at ? formatTimestampDate(d.last_activity_at) : "–"),
      },
    ],
    [],
  );
  const openForm = (deal: Deal | null) => {
    setEditing(deal);
    setFormOpen(true);
  };

  const late = deals.data?.filter((d) => d.late).length ?? 0;

  return (
    <>
      <PageHeader
        title="Deals"
        eyebrow={deals.data ? `${plural(deals.data.length, "deal")}${late ? ` · ${late} late` : ""}` : undefined}
        actions={
          <Button variant="primary" onClick={() => openForm(null)}>
            <Plus size={16} aria-hidden="true" />
            Add deal
          </Button>
        }
      />
      {deals.isPending && <Loading what="deals" />}
      {deals.isError && <LoadError error={deals.error} />}
      {deals.data && (
        <DataTable
          rows={deals.data}
          columns={columns}
          noun={{ one: "deal", many: "deals" }}
          label="Deals"
          defaultSort={{ id: "name", desc: false }}
          onOpen={(d) => navigate(`/deals/${d.id}`)}
          actions={(d) => <RowActions name={d.name} onEdit={() => openForm(d)} onDelete={() => deleteFlow.ask(d)} />}
          empty={
            <EmptyState
              message="No deals yet."
              action={
                <Button variant="primary" onClick={() => openForm(null)}>
                  Add deal
                </Button>
              }
            />
          }
        />
      )}
      <DealForm open={formOpen} onOpenChange={setFormOpen} deal={editing} />
      {deleteFlow.dialog}
    </>
  );
}
