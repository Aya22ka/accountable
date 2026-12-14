import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Field } from "../../components/Field";
import { FormDialog } from "../../components/FormDialog";
import { RecordPicker, type PickerOption } from "../../components/RecordPicker";
import { todayIso } from "../../lib/dates";
import { STAGES, STAGE_NAMES, isOpen } from "../deals";
import {
  useContacts,
  useMeta,
  useOrganizations,
  useSaveDeal,
  type ContactRow,
  type Deal,
  type Meta,
  type OrganizationRow,
  type Stage,
} from "../queries";
import { ContactForm } from "./ContactForm";
import { OrganizationForm } from "./OrganizationForm";
import { link } from "./links";
import { showSaveError } from "./server-errors";
import { useCloseIfUnreadable } from "./useCloseIfUnreadable";

const VALUE_MESSAGE = "Enter a whole number of dollars, zero or more";
const PROBABILITY_MESSAGE = "Enter a whole number from 0 to 100";

const FUTURE_CLOSE = "A won or lost deal can't have a close date in the future";

/** A link that's set can't be cleared, but one left blank by a delete can stay blank. */
function dealSchema(record?: Deal) {
  return z
    .object({
      name: z.string().trim().min(1, "Enter a name"),
      organization_id: link(record !== undefined && record.organization_id === null, "Choose an organization"),
      main_contact_id: link(record !== undefined && record.main_contact_id === null, "Choose a main contact"),
      stage: z.enum(["new", "qualified", "proposal", "negotiation", "won", "lost"]),
      value: z
        .string()
        .transform((text) => text.replace(/[$,\s]/g, ""))
        .pipe(z.string().regex(/^\d+$/, VALUE_MESSAGE))
        .transform(Number),
      probability: z
        .string()
        .trim()
        .regex(/^\d+$/, PROBABILITY_MESSAGE)
        .transform(Number)
        .pipe(z.number().max(100, PROBABILITY_MESSAGE)),
      close_date: z.string().min(1, "Choose a close date"),
    })
    .refine((deal) => isOpen(deal.stage) || deal.close_date <= todayIso(), {
      path: ["close_date"],
      message: FUTURE_CLOSE,
    });
}

type Input = z.input<ReturnType<typeof dealSchema>>;
type Output = z.output<ReturnType<typeof dealSchema>>;

type Props = {
  record?: Deal;
  defaultStage?: Stage;
  defaultOrganizationId?: number;
  defaultContactId?: number;
  onClose: () => void;
  onSaved?: (saved: Deal) => void;
};

type NewDealDefaults = Pick<Props, "defaultStage" | "defaultOrganizationId" | "defaultContactId">;

function usualProbability(meta: Meta, stage: Stage) {
  return meta.stages.find((item) => item.key === stage)?.probability;
}

function recordValues(record: Deal): Input {
  return {
    name: record.name,
    organization_id: record.organization_id,
    main_contact_id: record.main_contact_id,
    stage: record.stage,
    value: String(record.value),
    probability: String(record.probability),
    close_date: record.close_date,
  };
}

/** A new deal starts at its contact's organization, unless it was given one. */
function newDealValues(
  { defaultStage = "new", defaultOrganizationId, defaultContactId }: NewDealDefaults,
  meta: Meta,
  contacts: ContactRow[],
): Input {
  const contactOrganization = contacts.find((contact) => contact.id === defaultContactId)?.organization_id;
  return {
    name: "",
    organization_id: defaultOrganizationId ?? contactOrganization ?? null,
    main_contact_id: defaultContactId ?? null,
    stage: defaultStage,
    value: "",
    probability: String(usualProbability(meta, defaultStage) ?? ""),
    close_date: isOpen(defaultStage) ? "" : todayIso(),
  };
}

function contactOption(contact: ContactRow): PickerOption {
  return { id: contact.id, name: contact.name, hint: contact.organization_name };
}

/** The contacts at the chosen organization, or every contact before one is chosen. */
function contactsAt(contacts: ContactRow[], organizationId: number | null): PickerOption[] {
  const narrowed =
    organizationId === null ? contacts : contacts.filter((contact) => contact.organization_id === organizationId);
  return narrowed.map(contactOption);
}

/** The chosen contact stays on offer, even when it's at another organization. */
function withChosenContact(options: PickerOption[], contacts: ContactRow[], chosenId: number | null): PickerOption[] {
  const chosen = contacts.find((contact) => contact.id === chosenId);
  if (!chosen || options.some((option) => option.id === chosen.id)) return options;
  return [...options, contactOption(chosen)];
}

/** A link a delete left blank reads "None". */
function linkPlaceholder(leftBlank: boolean, choose: string) {
  return leftBlank ? "None" : choose;
}

type Adding = { kind: "organization" | "contact"; name: string };

/** The second dialog that adds a missing organization or contact, then links it. */
function AddLinkedRecord({
  adding,
  organizationId,
  onClose,
  onOrganization,
  onContact,
}: {
  adding: Adding;
  organizationId: number | null;
  onClose: () => void;
  onOrganization: (organizationId: number) => void;
  onContact: (contactId: number, contactOrganizationId: number | null) => void;
}) {
  if (adding.kind === "organization") {
    return (
      <OrganizationForm defaultName={adding.name} onClose={onClose} onSaved={(saved) => onOrganization(saved.id)} />
    );
  }
  return (
    <ContactForm
      defaultName={adding.name}
      defaultOrganizationId={organizationId}
      onClose={onClose}
      onSaved={(saved) => onContact(saved.id, saved.organization_id)}
    />
  );
}

/** The form's starting values need these, and it only reads them once. */
export function DealForm(props: Props) {
  const meta = useMeta();
  const contacts = useContacts();
  const organizations = useOrganizations();
  useCloseIfUnreadable([meta, contacts, organizations], props.onClose);

  if (!meta.data || !contacts.data || !organizations.data) return null;
  return <LoadedDealForm {...props} meta={meta.data} contacts={contacts.data} organizations={organizations.data} />;
}

function LoadedDealForm({
  record,
  onClose,
  onSaved,
  meta,
  contacts,
  organizations,
  ...newDealDefaults
}: Props & { meta: Meta; contacts: ContactRow[]; organizations: OrganizationRow[] }) {
  const save = useSaveDeal(record?.id);
  const [adding, setAdding] = useState<Adding | null>(null);

  const start = record ? recordValues(record) : newDealValues(newDealDefaults, meta, contacts);
  const lastOpenDate = useRef(record?.close_date ?? "");

  const {
    register,
    handleSubmit,
    control,
    setError,
    getValues,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<Input, unknown, Output>({ resolver: zodResolver(dealSchema(record)), defaultValues: start });

  const organizationId = useWatch({ control, name: "organization_id" });
  const mainContactId = useWatch({ control, name: "main_contact_id" });

  const contactOptions = useMemo(() => contactsAt(contacts, organizationId), [contacts, organizationId]);
  const pickerContacts = withChosenContact(contactOptions, contacts, mainContactId);

  function changeStage(leaving: Stage, stage: Stage) {
    const backToStart = record?.stage === stage;
    const probability = backToStart ? record.probability : usualProbability(meta, stage);
    if (probability !== undefined) setValue("probability", String(probability), { shouldValidate: true });

    // The date only changes on the way into or out of Won and Lost. Moving between
    // open stages leaves it alone, along with anything typed into it.
    if (isOpen(leaving) && isOpen(stage)) return;
    if (isOpen(leaving)) lastOpenDate.current = getValues("close_date");
    const closed = backToStart ? record.close_date : todayIso();
    setValue("close_date", isOpen(stage) ? lastOpenDate.current : closed);
    clearErrors("close_date");
  }

  function linkOrganization(chosenId: number) {
    setValue("organization_id", chosenId);
    clearErrors("organization_id");
  }

  /** Choosing a contact first fills in their organization too. */
  function linkContact(contactId: number, contactOrganizationId: number | null | undefined) {
    setValue("main_contact_id", contactId);
    clearErrors("main_contact_id");
    if (organizationId === null && contactOrganizationId) linkOrganization(contactOrganizationId);
  }

  function chooseContact(contactId: number) {
    linkContact(contactId, contacts.find((item) => item.id === contactId)?.organization_id);
  }

  const stageField = register("stage");
  function handleStageChange(event: ChangeEvent<HTMLSelectElement>) {
    // Read before the form takes the new stage.
    changeStage(getValues("stage"), event.target.value as Stage);
    return stageField.onChange(event);
  }

  async function submit(values: Output) {
    try {
      const saved = await save.mutateAsync(values);
      toast.success("Deal saved.");
      onSaved?.(saved);
      onClose();
    } catch (error) {
      showSaveError(error, { setError, getValues });
    }
  }

  return (
    <FormDialog
      title={record ? "Edit deal" : "Add deal"}
      submitLabel="Save deal"
      pending={save.isPending}
      onClose={onClose}
      onSubmit={handleSubmit(submit)}
    >
      <Field label="Name" htmlFor="deal-name" error={errors.name?.message}>
        <input id="deal-name" className="input" aria-invalid={!!errors.name} {...register("name")} />
      </Field>
      <div className="grid grid-cols-2 gap-3.5">
        <Field label="Organization" htmlFor="deal-organization" error={errors.organization_id?.message}>
          <Controller
            control={control}
            name="organization_id"
            render={({ field }) => (
              <RecordPicker
                id="deal-organization"
                label="Organization"
                noun="organization"
                value={field.value}
                options={organizations}
                placeholder={linkPlaceholder(record?.organization_id === null, "Choose an organization")}
                invalid={!!errors.organization_id}
                onChange={(id) => {
                  field.onChange(id);
                  clearErrors("organization_id");
                }}
                onAdd={(name) => setAdding({ kind: "organization", name })}
              />
            )}
          />
        </Field>
        <Field label="Main contact" htmlFor="deal-contact" error={errors.main_contact_id?.message}>
          <RecordPicker
            id="deal-contact"
            label="Main contact"
            noun="contact"
            value={mainContactId}
            options={pickerContacts}
            placeholder={linkPlaceholder(record?.main_contact_id === null, "Choose a main contact")}
            invalid={!!errors.main_contact_id}
            onChange={chooseContact}
            onAdd={(name) => setAdding({ kind: "contact", name })}
          />
        </Field>
        <Field label="Stage" htmlFor="deal-stage" error={errors.stage?.message}>
          <select id="deal-stage" className="input" {...stageField} onChange={handleStageChange}>
            {STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_NAMES[stage]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Value" htmlFor="deal-value" error={errors.value?.message}>
          <input
            id="deal-value"
            inputMode="numeric"
            className="input num"
            aria-invalid={!!errors.value}
            {...register("value")}
          />
        </Field>
        <Field label="Probability" htmlFor="deal-probability" error={errors.probability?.message}>
          <input
            id="deal-probability"
            inputMode="numeric"
            className="input num"
            aria-invalid={!!errors.probability}
            {...register("probability")}
          />
        </Field>
        <Field label="Close date" htmlFor="deal-close-date" error={errors.close_date?.message}>
          <input
            id="deal-close-date"
            type="date"
            className="input num"
            aria-invalid={!!errors.close_date}
            {...register("close_date")}
          />
        </Field>
      </div>
      {adding && (
        <AddLinkedRecord
          adding={adding}
          organizationId={organizationId}
          onClose={() => setAdding(null)}
          onOrganization={linkOrganization}
          onContact={linkContact}
        />
      )}
    </FormDialog>
  );
}
