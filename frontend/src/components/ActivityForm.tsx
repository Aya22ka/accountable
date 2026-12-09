// Log or edit an activity (ACT-1 to ACT-3). Done appears only when there's a follow-up date.
// Logged on a contact, it can be linked to one of the deals where they're the main contact.
import * as Checkbox from "@radix-ui/react-checkbox";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useCreateActivity, useUpdateActivity } from "../api/hooks";
import type { ActivityType, Deal, TimelineEntry } from "../api/types";
import { toIsoDate } from "../lib/format";
import { Field, FieldRow, SelectField, checkboxRowClass, inputClass } from "./Fields";
import { showServerErrors } from "./formErrors";
import { FormDialog } from "./FormDialog";
import styles from "./Timeline.module.css";
import { useToast } from "./Toasts";

export const ACTIVITY_LABELS: Record<ActivityType, string> = { note: "Note", call: "Call", email: "Email" };
const TYPE_OPTIONS = (Object.keys(ACTIVITY_LABELS) as ActivityType[]).map((t) => ({ value: t, label: ACTIVITY_LABELS[t] }));
const NO_DEAL = "none";

const schema = z.object({
  type: z.enum(["note", "call", "email"]),
  description: z.string().trim().min(1, "Enter a description"),
  occurred_at: z.string().min(1, "Enter when it happened"),
  follow_up_date: z.string(),
  done: z.boolean(),
  deal: z.string(),
});
type Values = z.infer<typeof schema>;
const FIELDS = ["type", "description", "occurred_at", "follow_up_date", "done"] as const;

/** A timestamp as the value of a datetime-local input, in local time. */
export function toLocalInput(timestamp: string | Date): string {
  const d = typeof timestamp === "string" ? new Date(timestamp) : timestamp;
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${toIsoDate(d)}T${time}`;
}

interface ActivityFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** An activity to edit. */
  activity?: TimelineEntry | null;
  /** For a new activity: the contact or deal it's logged on. */
  contactId?: number | null;
  dealId?: number | null;
  /** Logged on a contact: the deals where they're the main contact, to link one. */
  contactDeals?: Pick<Deal, "id" | "name">[];
}

function initial(activity?: TimelineEntry | null): Values {
  return {
    type: (activity?.kind as ActivityType) ?? "note",
    description: activity?.text ?? "",
    occurred_at: toLocalInput(activity?.occurred_at ?? new Date()),
    follow_up_date: activity?.follow_up_date ?? "",
    done: activity?.done ?? false,
    deal: NO_DEAL,
  };
}

export function ActivityForm({ open, onOpenChange, activity, contactId, dealId, contactDeals }: ActivityFormProps) {
  const editing = !!activity;
  const create = useCreateActivity();
  const update = useUpdateActivity();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState, reset, setError, control } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: initial(activity),
  });
  const followUp = useWatch({ control, name: "follow_up_date" });

  useEffect(() => {
    if (open) {
      reset(initial(activity));
      setFormError(null);
    }
  }, [open, activity, reset]);

  const showDeals = !editing && !dealId && contactDeals && contactDeals.length > 0;
  const dealOptions = [
    { value: NO_DEAL, label: "No deal" },
    ...(contactDeals ?? []).map((d) => ({ value: String(d.id), label: d.name })),
  ];

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      type: values.type,
      description: values.description.trim(),
      occurred_at: new Date(values.occurred_at).toISOString(),
      follow_up_date: values.follow_up_date || null,
      done: values.follow_up_date ? values.done : false,
    };
    try {
      if (editing) {
        await update.mutateAsync({ id: activity!.id, ...body });
      } else {
        const linkedDeal = dealId ?? (values.deal !== NO_DEAL ? Number(values.deal) : null);
        await create.mutateAsync({ ...body, contact_id: contactId ?? null, deal_id: linkedDeal });
      }
      toast.success(editing ? "Activity saved" : "Activity logged");
      onOpenChange(false);
    } catch (error) {
      setFormError(showServerErrors(error, setError, FIELDS));
    }
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit activity" : "Log activity"}
      onSubmit={submit}
      saving={formState.isSubmitting}
      formError={formError}
      submitLabel={editing ? "Save" : "Log activity"}
    >
      <FieldRow>
        <Field label="Type" required error={formState.errors.type?.message}>
          {(c) => (
            <Controller
              control={control}
              name="type"
              render={({ field }) => (
                <SelectField {...c} value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={TYPE_OPTIONS} />
              )}
            />
          )}
        </Field>
        <Field label="When" required error={formState.errors.occurred_at?.message}>
          {(c) => <input className={inputClass} type="datetime-local" {...c} {...register("occurred_at")} />}
        </Field>
      </FieldRow>
      <Field label="Description" required error={formState.errors.description?.message}>
        {(c) => <textarea className={inputClass} rows={3} placeholder="What happened, or what needs doing" {...c} {...register("description")} />}
      </Field>
      {showDeals && (
        <Field label="Deal" hint="Optional. Links the activity to one of their deals too.">
          {(c) => (
            <Controller
              control={control}
              name="deal"
              render={({ field }) => (
                <SelectField {...c} value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={dealOptions} />
              )}
            />
          )}
        </Field>
      )}
      <FieldRow>
        <Field label="Follow-up date" hint="Optional. Shows on the dashboard until it's done." error={formState.errors.follow_up_date?.message}>
          {(c) => <input className={inputClass} type="date" {...c} {...register("follow_up_date")} />}
        </Field>
        {followUp ? (
          <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 26 }}>
            <Controller
              control={control}
              name="done"
              render={({ field }) => (
                <label className={checkboxRowClass}>
                  <Checkbox.Root
                    className={styles.checkbox}
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                  >
                    <Checkbox.Indicator>
                      <Check size={13} strokeWidth={3} aria-hidden="true" />
                    </Checkbox.Indicator>
                  </Checkbox.Root>
                  Done
                </label>
              )}
            />
          </div>
        ) : (
          <div />
        )}
      </FieldRow>
    </FormDialog>
  );
}
