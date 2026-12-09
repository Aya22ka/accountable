// Forms open in a dialog (spec 4.6). Escape closes, and focus returns to the button that opened it (Radix).
import * as Dialog from "@radix-ui/react-dialog";
import { CircleAlert, X } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { Button } from "./Button";
import styles from "./Dialog.module.css";

interface FormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  saving?: boolean;
  /** A message about the whole form, such as the server being unreachable. */
  formError?: string | null;
  submitLabel?: string;
  children: ReactNode;
}

export function FormDialog({
  open,
  onOpenChange,
  title,
  onSubmit,
  saving = false,
  formError,
  submitLabel = "Save",
  children,
}: FormDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.content} aria-describedby={undefined}>
          <Dialog.Title className={styles.title}>{title}</Dialog.Title>
          <form onSubmit={onSubmit} noValidate>
            <div className={styles.body}>
              {formError && (
                <div className={styles.formError} role="alert">
                  <CircleAlert size={17} aria-hidden="true" style={{ flex: "none", marginTop: 1 }} />
                  <span>{formError}</span>
                </div>
              )}
              {children}
            </div>
            <div className={styles.footer}>
              <Dialog.Close asChild>
                <Button variant="secondary">Cancel</Button>
              </Dialog.Close>
              <Button variant="primary" type="submit" disabled={saving}>
                {saving ? "Saving…" : submitLabel}
              </Button>
            </div>
          </form>
          <Dialog.Close asChild>
            <Button variant="ghost" iconOnly size="small" label="Close" className={styles.close}>
              <X size={17} aria-hidden="true" />
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
