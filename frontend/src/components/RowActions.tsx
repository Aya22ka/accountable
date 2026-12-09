import { Pencil, Trash2 } from "lucide-react";
import { Button } from "./Button";

/** Edit and Delete on a table row: icon buttons with text for screen readers, always visible (spec 4.6). */
export function RowActions({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <>
      <Button variant="ghost" iconOnly size="small" label={`Edit ${name}`} onClick={onEdit}>
        <Pencil size={15} aria-hidden="true" />
      </Button>
      <Button variant="ghost" iconOnly size="small" label={`Delete ${name}`} onClick={onDelete}>
        <Trash2 size={15} aria-hidden="true" />
      </Button>
    </>
  );
}
