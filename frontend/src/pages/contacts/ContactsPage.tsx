import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useContacts } from "../../api/hooks";
import type { ContactRow, Status } from "../../api/types";
import { STATUS_LABELS, StatusBadge } from "../../components/Badges";
import { Button } from "../../components/Button";
import { DataTable, nameLinkClass, type Column } from "../../components/DataTable";
import { useDeleteFlow } from "../../components/DeleteFlow";
import { EmptyState } from "../../components/EmptyState";
import { PageHeader } from "../../components/layout/PageHeader";
import { LoadError, Loading } from "../../components/LoadState";
import recordStyles from "../../components/Record.module.css";
import { RowActions } from "../../components/RowActions";
import { formatTimestampDate, plural } from "../../lib/format";
import { ContactForm } from "./ContactForm";

const FILTERS: { value: Status | null; label: string }[] = [
  { value: null, label: "All" },
  { value: "lead", label: "Leads" },
  { value: "qualified", label: "Qualified" },
  { value: "customer", label: "Customers" },
];

function isStatus(value: string | null): value is Status {
  return value === "lead" || value === "qualified" || value === "customer";
}

export function ContactsPage() {
  const contacts = useContacts();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const statusParam = params.get("status");
  const status = isStatus(statusParam) ? statusParam : null;
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ContactRow | null>(null);
  const deleteFlow = useDeleteFlow("contact");

  const rows = useMemo(
    () => (contacts.data ?? []).filter((c) => !status || c.status === status),
    [contacts.data, status],
  );

  const columns = useMemo<Column<ContactRow>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        value: (c) => c.name,
        searchable: true,
        cell: (c) => (
          <Link to={`/contacts/${c.id}`} className={nameLinkClass}>
            {c.name}
          </Link>
        ),
      },
      {
        id: "organization",
        header: "Organization",
        value: (c) => c.organization_name,
        searchable: true,
        cell: (c) => (c.organization_id ? <Link to={`/organizations/${c.organization_id}`}>{c.organization_name}</Link> : "–"),
      },
      { id: "job_title", header: "Job title", value: (c) => c.job_title, searchable: true },
      { id: "email", header: "Email", value: (c) => c.email, searchable: true },
      { id: "phone", header: "Phone", value: (c) => c.phone, searchable: true, mono: true },
      { id: "status", header: "Status", value: (c) => STATUS_LABELS[c.status], searchable: true, cell: (c) => <StatusBadge status={c.status} /> },
      {
        id: "last_activity",
        header: "Last activity",
        value: (c) => c.last_activity_at,
        align: "right",
        mono: true,
        descFirst: true,
        cell: (c) => (c.last_activity_at ? formatTimestampDate(c.last_activity_at) : "–"),
      },
    ],
    [],
  );

  const openForm = (contact: ContactRow | null) => {
    setEditing(contact);
    setFormOpen(true);
  };

  const setStatus = (value: Status | null) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set("status", value);
      else next.delete("status");
      next.delete("page");
      return next;
    });

  const filterLabel = FILTERS.find((f) => f.value === status)!.label;

  return (
    <>
      <PageHeader
        title="Contacts"
        eyebrow={contacts.data ? (status ? `${plural(rows.length, "contact")} · ${filterLabel.toLowerCase()}` : plural(rows.length, "contact")) : undefined}
        actions={
          <Button variant="primary" onClick={() => openForm(null)}>
            <Plus size={16} aria-hidden="true" />
            Add contact
          </Button>
        }
      />
      {contacts.isPending && <Loading what="contacts" />}
      {contacts.isError && <LoadError error={contacts.error} />}
      {contacts.data && (
        <DataTable
          rows={rows}
          columns={columns}
          noun={{ one: "contact", many: status ? filterLabel.toLowerCase() : "contacts" }}
          label="Contacts"
          defaultSort={{ id: "name", desc: false }}
          onOpen={(c) => navigate(`/contacts/${c.id}`)}
          actions={(c) => <RowActions name={c.name} onEdit={() => openForm(c)} onDelete={() => deleteFlow.ask(c)} />}
          toolbar={
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span className={recordStyles.filterLabel} id="status-filter-label">
                Status
              </span>
              <div className={recordStyles.filter} role="group" aria-labelledby="status-filter-label">
                {FILTERS.map((f) => (
                  <button key={f.label} type="button" aria-pressed={f.value === status} onClick={() => setStatus(f.value)}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          }
          empty={
            contacts.data.length === 0 ? (
              <EmptyState
                message="No contacts yet."
                action={
                  <Button variant="primary" onClick={() => openForm(null)}>
                    Add contact
                  </Button>
                }
              />
            ) : undefined
          }
        />
      )}
      <ContactForm open={formOpen} onOpenChange={setFormOpen} contact={editing} />
      {deleteFlow.dialog}
    </>
  );
}
