import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useOrganizations } from "../../api/hooks";
import type { OrganizationRow } from "../../api/types";
import { Button } from "../../components/Button";
import { DataTable, nameLinkClass, type Column } from "../../components/DataTable";
import { useDeleteFlow } from "../../components/DeleteFlow";
import { EmptyState } from "../../components/EmptyState";
import { PageHeader } from "../../components/layout/PageHeader";
import { LoadError, Loading } from "../../components/LoadState";
import { RowActions } from "../../components/RowActions";
import { formatCount, formatMoney, formatTimestampDate, plural } from "../../lib/format";
import { OrganizationForm } from "./OrganizationForm";

export function OrganizationsPage() {
  const organizations = useOrganizations();
  const navigate = useNavigate();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OrganizationRow | null>(null);
  const deleteFlow = useDeleteFlow("organization");

  const columns = useMemo<Column<OrganizationRow>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        value: (o) => o.name,
        searchable: true,
        cell: (o) => (
          <Link to={`/organizations/${o.id}`} className={nameLinkClass}>
            {o.name}
          </Link>
        ),
      },
      { id: "industry", header: "Industry", value: (o) => o.industry, searchable: true },
      { id: "website", header: "Website", value: (o) => o.website?.replace(/^https?:\/\//, "") ?? null, searchable: true },
      { id: "contacts", header: "Contacts", value: (o) => o.contact_count, align: "right", mono: true, descFirst: true, cell: (o) => formatCount(o.contact_count) },
      { id: "open_deals", header: "Open deals", value: (o) => o.open_deal_count, align: "right", mono: true, descFirst: true, cell: (o) => formatCount(o.open_deal_count) },
      { id: "pipeline", header: "Open pipeline (USD)", value: (o) => o.open_pipeline, align: "right", mono: true, descFirst: true, cell: (o) => formatMoney(o.open_pipeline).replace(" USD", "") },
      {
        id: "last_activity",
        header: "Last activity",
        value: (o) => o.last_activity_at,
        align: "right",
        mono: true,
        descFirst: true,
        cell: (o) => (o.last_activity_at ? formatTimestampDate(o.last_activity_at) : "–"),
      },
    ],
    [],
  );

  const openForm = (org: OrganizationRow | null) => {
    setEditing(org);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Organizations"
        eyebrow={organizations.data ? plural(organizations.data.length, "organization") : undefined}
        actions={
          <Button variant="primary" onClick={() => openForm(null)}>
            <Plus size={16} aria-hidden="true" />
            Add organization
          </Button>
        }
      />
      {organizations.isPending && <Loading what="organizations" />}
      {organizations.isError && <LoadError error={organizations.error} />}
      {organizations.data && (
        <DataTable
          rows={organizations.data}
          columns={columns}
          noun={{ one: "organization", many: "organizations" }}
          label="Organizations"
          defaultSort={{ id: "name", desc: false }}
          onOpen={(o) => navigate(`/organizations/${o.id}`)}
          actions={(o) => <RowActions name={o.name} onEdit={() => openForm(o)} onDelete={() => deleteFlow.ask(o)} />}
          empty={
            <EmptyState
              message="No organizations yet."
              action={
                <Button variant="primary" onClick={() => openForm(null)}>
                  Add organization
                </Button>
              }
            />
          }
        />
      )}
      <OrganizationForm open={formOpen} onOpenChange={setFormOpen} organization={editing} />
      {deleteFlow.dialog}
    </>
  );
}
