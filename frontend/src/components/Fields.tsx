// Form fields: a visible label above each field, "Required" on required ones, and errors under the
// field in the Raspberry text shade with an icon, linked with aria-describedby (spec 4.6, 4.8).
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, CircleAlert } from "lucide-react";
import { useId, type ReactNode } from "react";
import styles from "./Fields.module.css";

export interface ControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
}

interface FieldProps {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: (control: ControlProps) => ReactNode;
  className?: string;
}

export function Field({ label, required, error, hint, children, className }: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={[styles.field, className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className={styles.label}>
        {label}
        {required && <span className={styles.required}>Required</span>}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, "aria-required": required || undefined })}
      {hint && !error && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error}>
          <CircleAlert size={15} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

export function FieldRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}

export const inputClass = styles.input;
export const checkboxRowClass = styles.checkboxRow;

export interface Option<T extends string = string> {
  value: T;
  label: string;
  detail?: string;
}

interface SelectFieldProps<T extends string> extends ControlProps {
  value: T | "";
  onChange: (value: T) => void;
  options: Option<T>[];
  placeholder?: string;
  onBlur?: () => void;
}

/** A select for a short fixed list (stage, status, type), on Radix Select. */
export function SelectField<T extends string>({ value, onChange, options, placeholder, onBlur, ...control }: SelectFieldProps<T>) {
  return (
    <Select.Root value={value || undefined} onValueChange={(v) => onChange(v as T)} onOpenChange={(open) => !open && onBlur?.()}>
      <Select.Trigger className={styles.trigger} {...control}>
        <span className={styles.triggerText}>
          <Select.Value placeholder={placeholder ?? "Choose…"} />
        </span>
        <Select.Icon>
          <ChevronDown size={16} aria-hidden="true" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className={styles.content} position="popper" sideOffset={4}>
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item key={option.value} value={option.value} className={styles.option}>
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check size={15} aria-hidden="true" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
