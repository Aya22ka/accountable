import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { useCreateContact, useOrganizations, useUpdateContact } from "../../api/hooks";
import type { Contact, Status } from "../../api/types";
import { STATUS_LABELS } from "../../components/Badges";
import { Field, FieldRow, SelectField, inputClass } from "../../components/Fields";
import { changedOnly, optionalText, showServerErrors } from "../../components/formErrors";
import { FormDialog } from "../../components/FormDialog";
import { SearchableSelect } from "../../components/SearchableSelect";
import { useToast } from "../../components/Toasts";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name"),
  email: z.string().trim().refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter an email address like name@example.com"),
  phone: z.string(),
  job_title: z.string(),
  organization_id: z.number().nullable(),
  status: z.enum(["lead", "qualified", "customer"]),
});
type Values = z.infer<typeof schema>;
const FIELDS = ["name", "email", "phone", "job_title", "organization_id", "status"] as const;

interface ContactFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: Contact | null;
  /** For a new contact, the organization to start with. */
  organizationId?: number | null;
  onSaved?: (contact: Contact) => void;
}

function initial(contact?: Contact | null, organizationId?: number | null): Values {
  return {
    name: contact?.name ?? "",
    email: contact?.email ?? "",
    phone: contact?.phone ?? "",
    job_title: contact?.job_title ?? "",
    organization_id: contact ? contact.organization_id : (organizationId ?? null),
    status: contact?.status ?? "lead",
  };
}

const STATUS_OPTIONS = (Object.keys(STATUS_LABELS) as Status[]).map((s) => ({ value: s, label: STATUS_LABELS[s] }));

export function ContactForm({ open, onOpenChange, contact, organizationId, onSaved }: ContactFormProps) {
  const editing = !!contact;
  const create = useCreateContact();
  const update = useUpdateContact();
  const organizations = useOrganizations();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState, reset, setError, control } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: initial(contact, organizationId),
  });

  useEffect(() => {
    if (open) {
      reset(initial(contact, organizationId));
      setFormError(null);
    }
  }, [open, contact, organizationId, reset]);

  const orgOptions = useMemo(
    () => (organizations.data ?? []).map((o) => ({ value: String(o.id), label: o.name, detail: o.industry ?? undefined })),
    [organizations.data],
  );

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      name: values.name.trim(),
      email: optionalText(values.email),
      phone: optionalText(values.phone),
      job_title: optionalText(values.job_title),
      organization_id: values.organization_id,
      status: values.status,
    };
    try {
      const saved = editing
        ? await update.mutateAsync({ id: contact!.id, ...changedOnly(body, formState.dirtyFields) })
        : await create.mutateAsync(body);
      toast.success("Contact saved");
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      setFormError(showServerErrors(error, setError, FIELDS));
    }
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${contact!.name}` : "New contact"}
      onSubmit={submit}
      saving={formState.isSubmitting}
      formError={formError}
    >
      <Field label="Name" required error={formState.errors.name?.message}>
        {(c) => <input className={inputClass} autoComplete="off" {...c} {...register("name")} />}
      </Field>
      <FieldRow>
        <Field label="Email" error={formState.errors.email?.message}>
          {(c) => <input className={inputClass} type="email" autoComplete="off" {...c} {...register("email")} />}
        </Field>
        <Field label="Phone" error={formState.errors.phone?.message}>
          {(c) => <input className={inputClass} type="tel" autoComplete="off" {...c} {...register("phone")} />}
        </Field>
      </FieldRow>
      <Field label="Job title" error={formState.errors.job_title?.message}>
        {(c) => <input className={inputClass} autoComplete="off" {...c} {...register("job_title")} />}
      </Field>
      <FieldRow>
        <Field label="Organization" error={formState.errors.organization_id?.message}>
          {(c) => (
            <Controller
              control={control}
              name="organization_id"
              render={({ field }) => (
                <SearchableSelect
                  {...c}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={orgOptions}
                  placeholder="No organization"
                  noneLabel="No organization"
                  searchLabel="Search organizations"
                />
              )}
            />
          )}
        </Field>
        <Field label="Status" required error={formState.errors.status?.message}>
          {(c) => (
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <SelectField {...c} value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={STATUS_OPTIONS} />
              )}
            />
          )}
        </Field>
      </FieldRow>
    </FormDialog>
  );
}
