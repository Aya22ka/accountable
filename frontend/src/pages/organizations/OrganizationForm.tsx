import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useCreateOrganization, useOrganizations, useUpdateOrganization } from "../../api/hooks";
import type { Organization } from "../../api/types";
import { Field, inputClass } from "../../components/Fields";
import { changedOnly, optionalText, showServerErrors } from "../../components/formErrors";
import { FormDialog } from "../../components/FormDialog";
import { useToast } from "../../components/Toasts";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name"),
  website: z.string(),
  industry: z.string(),
  notes: z.string(),
});
type Values = z.infer<typeof schema>;
const FIELDS = ["name", "website", "industry", "notes"] as const;

interface OrganizationFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization?: Organization | null;
  onSaved?: (organization: Organization) => void;
}

function initial(org?: Organization | null): Values {
  return { name: org?.name ?? "", website: org?.website ?? "", industry: org?.industry ?? "", notes: org?.notes ?? "" };
}

export function OrganizationForm({ open, onOpenChange, organization, onSaved }: OrganizationFormProps) {
  const editing = !!organization;
  const create = useCreateOrganization();
  const update = useUpdateOrganization();
  const toast = useToast();
  const organizations = useOrganizations();
  const [formError, setFormError] = useState<string | null>(null);
  const industriesId = useId();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial(organization) });
  const { register, handleSubmit, formState, reset, setError } = form;

  useEffect(() => {
    if (open) {
      reset(initial(organization));
      setFormError(null);
    }
  }, [open, organization, reset]);

  const industries = [...new Set((organizations.data ?? []).map((o) => o.industry).filter(Boolean) as string[])].sort();

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      name: values.name.trim(),
      website: optionalText(values.website),
      industry: optionalText(values.industry),
      notes: optionalText(values.notes),
    };
    try {
      const saved = editing
        ? await update.mutateAsync({ id: organization!.id, ...changedOnly(body, formState.dirtyFields) })
        : await create.mutateAsync(body);
      toast.success("Organization saved");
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
      title={editing ? `Edit ${organization!.name}` : "New organization"}
      onSubmit={submit}
      saving={formState.isSubmitting}
      formError={formError}
    >
      <Field label="Name" required error={formState.errors.name?.message}>
        {(control) => <input className={inputClass} autoComplete="off" {...control} {...register("name")} />}
      </Field>
      <Field label="Website" error={formState.errors.website?.message}>
        {(control) => <input className={inputClass} type="url" inputMode="url" placeholder="https://" {...control} {...register("website")} />}
      </Field>
      <Field label="Industry" hint="Type a new one, or pick one already in use" error={formState.errors.industry?.message}>
        {(control) => (
          <>
            <input className={inputClass} list={industriesId} autoComplete="off" {...control} {...register("industry")} />
            <datalist id={industriesId}>
              {industries.map((i) => (
                <option key={i} value={i} />
              ))}
            </datalist>
          </>
        )}
      </Field>
      <Field label="Notes" error={formState.errors.notes?.message}>
        {(control) => <textarea className={inputClass} rows={4} {...control} {...register("notes")} />}
      </Field>
    </FormDialog>
  );
}
