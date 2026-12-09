import { useState } from "react";
import { errorMessage } from "../api/client";
import { useDeleteContact, useDeleteDeal, useDeleteOrganization, type RecordKind } from "../api/hooks";
import { ConfirmDelete } from "./ConfirmDelete";
import { useToast } from "./Toasts";

const DONE: Record<RecordKind, string> = {
  organization: "Organization deleted",
  contact: "Contact deleted",
  deal: "Deal deleted",
};

/** Asks before deleting a record, deletes it, and says so. */
export function useDeleteFlow(kind: RecordKind, onDeleted?: () => void) {
  const [target, setTarget] = useState<{ id: number; name: string } | null>(null);
  const org = useDeleteOrganization();
  const contact = useDeleteContact();
  const deal = useDeleteDeal();
  const mutation = kind === "organization" ? org : kind === "contact" ? contact : deal;
  const toast = useToast();

  const dialog = target ? (
    <ConfirmDelete
      kind={kind}
      id={target.id}
      name={target.name}
      open
      deleting={mutation.isPending}
      onOpenChange={(open) => !open && setTarget(null)}
      onConfirm={() =>
        mutation.mutate(target.id, {
          onSuccess: () => {
            toast.success(DONE[kind]);
            setTarget(null);
            onDeleted?.();
          },
          onError: (error) => {
            toast.error(errorMessage(error));
            setTarget(null);
          },
        })
      }
    />
  ) : null;

  return { ask: (record: { id: number; name: string }) => setTarget({ id: record.id, name: record.name }), dialog };
}
