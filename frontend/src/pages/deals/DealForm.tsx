import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useContacts, useCreateDeal, useOrganizations, useToday, useUpdateDeal } from "../../api/hooks";
import type { Deal, DealDetail } from "../../api/types";
import { Field, FieldRow, SelectField, inputClass } from "../../components/Fields";
import { changedOnly, showServerErrors } from "../../components/formErrors";
import { FormDialog } from "../../components/FormDialog";
import { SearchableSelect } from "../../components/SearchableSelect";
import { useToast } from "../../components/Toasts";
import { expectedRevenue, formatMoney, toIsoDate } from "../../lib/format";
import { isOpen, STAGE_LABELS, STAGES, USUAL_PROBABILITY, type Stage } from "../../lib/stages";

const wholeNumber = (v: string) => v.replace(/[,$\s]/g, "");

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name"),
  organization_id: z.number().nullable(),
  contact_id: z.number().nullable(),
  stage: z.enum(["new", "qualified", "proposal", "negotiation", "won", "lost"]),
  value: z
    .string()
    .refine((v) => wholeNumber(v) !== "", "Enter a value in US dollars")
    .refine((v) => !wholeNumber(v).startsWith("-"), "Value can't be less than zero")
    .refine((v) => wholeNumber(v) === "" || wholeNumber(v).startsWith("-") || /^\d+$/.test(wholeNumber(v)), "Enter whole dollars, such as 48000")
    .refine((v) => !/^\d+$/.test(wholeNumber(v)) || Number(wholeNumber(v)) <= 1_000_000_000_000, "That value is too large"),
  probability: z
    .string()
    .refine((v) => v.trim() !== "", "Enter a probability from 0 to 100")
    .refine((v) => v.trim() === "" || /^-?\d+$/.test(v.trim()), "Enter a whole number from 0 to 100")
    .refine((v) => !/^-?\d+$/.test(v.trim()) || (Number(v) >= 0 && Number(v) <= 100), "Probability must be between 0 and 100"),
  close_date: z.string().min(1, "Enter a close date"),
});
type Values = z.infer<typeof schema>;
const FIELDS = ["name", "organization_id", "contact_id", "stage", "value", "probability", "close_date"] as const;

const STAGE_OPTIONS = STAGES.map((s) => ({ value: s, label: STAGE_LABELS[s] }));

interface DealFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: Deal | null;
  /** For a new deal: the stage chosen (Add deal in a pipeline column), organization and contact. */
  stage?: Stage;
  organizationId?: number | null;
  contactId?: number | null;
  onSaved?: (deal: DealDetail) => void;
}

/**
 * A new deal's close date: today in Won or Lost, where it's the actual close date (Decision 5), and in 30 days
 * in an open stage, where it's the expected one.
 */
export function defaultCloseDate(stage: Stage, today: string): string {
  if (!isOpen(stage)) return today;
  const d = new Date(today + "T00:00:00");
  d.setDate(d.getDate() + 30);
  return toIsoDate(d);
}

function initial(deal: Deal | null | undefined, props: DealFormProps, today: string): Values {
  if (deal) {
    return {
      name: deal.name,
      organization_id: deal.organization_id,
      contact_id: deal.contact_id,
      stage: deal.stage,
      value: String(deal.value),
      probability: String(deal.probability),
      close_date: deal.close_date,
    };
  }
  const stage = props.stage ?? "new";
  return {
    name: "",
    organization_id: props.organizationId ?? null,
    contact_id: props.contactId ?? null,
    stage,
    value: "",
    probability: String(USUAL_PROBABILITY[stage]),
    close_date: defaultCloseDate(stage, today),
  };
}

export function DealForm(props: DealFormProps) {
  const { open, onOpenChange, deal, onSaved } = props;
  const editing = !!deal;
  const create = useCreateDeal();
  const update = useUpdateDeal();
  const organizations = useOrganizations();
  const contacts = useContacts();
  const today = useToday();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const probabilityByHand = useRef(false);
  const closeDateByHand = useRef(false);
  // The server's today once it has answered; the computer's until then (they run on the same computer).
  const todayIso = today.data ?? toIsoDate(new Date());

  const { register, handleSubmit, formState, reset, setError, control, setValue, getValues } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: initial(deal, props, todayIso),
  });

  useEffect(() => {
    if (open) {
      reset(initial(deal, props, todayIso));
      probabilityByHand.current = false;
      closeDateByHand.current = false;
      setFormError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deal, props.stage, props.organizationId, props.contactId, reset]);

  // If the server's today arrives after a new-deal form opened, its default close date follows it.
  useEffect(() => {
    if (open && !editing && !closeDateByHand.current) {
      setValue("close_date", defaultCloseDate(getValues("stage"), todayIso));
    }
  }, [open, editing, todayIso, setValue, getValues]);

  const orgOptions = useMemo(
    () => (organizations.data ?? []).map((o) => ({ value: String(o.id), label: o.name, detail: o.industry ?? undefined })),
    [organizations.data],
  );
  const contactOptions = useMemo(
    () =>
      (contacts.data ?? []).map((c) => ({
        value: String(c.id),
        label: c.name,
        detail: c.organization_name ?? undefined,
      })),
    [contacts.data],
  );

  const [value, probability] = useWatch({ control, name: ["value", "probability"] });
  const preview =
    /^\d+$/.test(wholeNumber(value ?? "")) && /^\d+$/.test((probability ?? "").trim()) && Number(probability) <= 100
      ? expectedRevenue(Number(wholeNumber(value)), Number(probability))
      : null;

  function stageChanged(stage: Stage) {
    // A new stage brings its usual probability, unless the probability was typed by hand in this form.
    if (!probabilityByHand.current) {
      setValue("probability", String(USUAL_PROBABILITY[stage]), { shouldDirty: true, shouldValidate: true });
    }
    // A new deal's close date follows the stage too, unless it was typed by hand. (On an existing deal,
    // the server sets the close date to today when the stage changes to Won or Lost.)
    if (!editing && !closeDateByHand.current) {
      setValue("close_date", defaultCloseDate(stage, todayIso), { shouldDirty: true, shouldValidate: true });
    }
  }

  function contactChanged(contactId: number | null) {
    // Picking a contact whose organization is set, on a deal with none, fills in the organization.
    const contact = contacts.data?.find((c) => c.id === contactId);
    if (contact?.organization_id && getValues("organization_id") === null) {
      setValue("organization_id", contact.organization_id, { shouldDirty: true });
    }
  }

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      name: values.name.trim(),
      organization_id: values.organization_id,
      contact_id: values.contact_id,
      stage: values.stage,
      value: Number(wholeNumber(values.value)),
      probability: Number(values.probability),
      close_date: values.close_date,
    };
    try {
      let saved: DealDetail;
      if (editing) {
        const changes = changedOnly(body, formState.dirtyFields);
        // A probability that only followed the stage is left to the server's stage rules.
        if (changes.stage && !probabilityByHand.current) delete changes.probability;
        saved = await update.mutateAsync({ id: deal!.id, ...changes });
      } else {
        saved = await create.mutateAsync(body);
      }
      toast.success("Deal saved");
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
      title={editing ? `Edit ${deal!.name}` : "New deal"}
      onSubmit={submit}
      saving={formState.isSubmitting}
      formError={formError}
    >
      <Field label="Name" required error={formState.errors.name?.message}>
        {(c) => <input className={inputClass} autoComplete="off" placeholder="Such as Acme renewal" {...c} {...register("name")} />}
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
        <Field label="Main contact" error={formState.errors.contact_id?.message}>
          {(c) => (
            <Controller
              control={control}
              name="contact_id"
              render={({ field }) => (
                <SearchableSelect
                  {...c}
                  value={field.value}
                  onChange={(v) => {
                    field.onChange(v);
                    contactChanged(v);
                  }}
                  onBlur={field.onBlur}
                  options={contactOptions}
                  placeholder="No main contact"
                  noneLabel="No main contact"
                  searchLabel="Search contacts"
                />
              )}
            />
          )}
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Stage" required error={formState.errors.stage?.message}>
          {(c) => (
            <Controller
              control={control}
              name="stage"
              render={({ field }) => (
                <SelectField
                  {...c}
                  value={field.value}
                  onChange={(v) => {
                    field.onChange(v);
                    stageChanged(v);
                  }}
                  onBlur={field.onBlur}
                  options={STAGE_OPTIONS}
                />
              )}
            />
          )}
        </Field>
        <Field label="Close date" required error={formState.errors.close_date?.message}>
          {(c) => <input className={inputClass} type="date" {...c} {...register("close_date", { onChange: () => (closeDateByHand.current = true) })} />}
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Value in USD" required error={formState.errors.value?.message}>
          {(c) => <input className={inputClass} inputMode="numeric" autoComplete="off" placeholder="Whole dollars" {...c} {...register("value")} />}
        </Field>
        <Field
          label="Probability of close (%)"
          required
          error={formState.errors.probability?.message}
          hint={preview !== null ? `Expected revenue ${formatMoney(preview)}` : undefined}
        >
          {(c) => (
            <input
              className={inputClass}
              inputMode="numeric"
              autoComplete="off"
              {...c}
              {...register("probability", { onChange: () => (probabilityByHand.current = true) })}
            />
          )}
        </Field>
      </FieldRow>
    </FormDialog>
  );
}
