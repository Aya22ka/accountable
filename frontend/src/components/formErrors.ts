import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError, errorMessage } from "../api/client";

/**
 * Puts the server's field errors next to their fields. Returns a message for the whole form
 * when the error isn't about one of the form's fields (such as the server being unreachable).
 */
export function showServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
): string | null {
  if (error instanceof ApiError && error.status === 422) {
    const errors = error.errors.length ? error.errors : error.field ? [{ field: error.field, message: error.message }] : [];
    const onFields = errors.filter((e) => fields.includes(e.field));
    for (const e of onFields) setError(e.field as Path<T>, { type: "server", message: e.message });
    if (onFields.length === errors.length && onFields.length > 0) return null;
  }
  return errorMessage(error);
}

/** Text from a form, trimmed, with empty text sent as null. */
export function optionalText(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
}

/** Only the fields the user changed, for a PATCH. */
export function changedOnly<T extends Record<string, unknown>>(values: T, dirty: Partial<Record<keyof T, unknown>>): Partial<T> {
  const result: Partial<T> = {};
  for (const key of Object.keys(values) as (keyof T)[]) {
    if (dirty[key]) result[key] = values[key];
  }
  return result;
}
