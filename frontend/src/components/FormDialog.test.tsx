import { render, screen, within } from "@testing-library/react";
import type { FormEvent } from "react";
import { describe, expect, it, vi } from "vitest";

import { user } from "../test-utils";
import { FormDialog } from "./FormDialog";

type Submit = (event: FormEvent<HTMLFormElement>) => Promise<void>;

function show({ onSubmit = vi.fn<Submit>(async () => undefined), pending = false } = {}) {
  const onClose = vi.fn();
  const view = render(
    <FormDialog title="Add thing" submitLabel="Save thing" pending={pending} onClose={onClose} onSubmit={onSubmit}>
      <label>
        Name
        <input name="name" />
      </label>
    </FormDialog>,
  );
  return { ...view, onClose, onSubmit };
}

function dialog() {
  return within(screen.getByRole("dialog", { name: "Add thing" }));
}

/** A save that finishes when the test says so. */
function slowSave() {
  let finish: () => void = () => undefined;
  const onSubmit = vi.fn<Submit>(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  return { onSubmit, finish: () => finish() };
}

describe("a form dialog", () => {
  it("shows its title, its fields and its buttons", () => {
    show();
    expect(dialog().getByLabelText("Name")).toBeTruthy();
    expect(dialog().getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(dialog().getByRole("button", { name: "Save thing" })).toBeTruthy();
  });

  it("saves on submit", async () => {
    const { onSubmit, onClose } = show();
    await user().click(dialog().getByRole("button", { name: "Save thing" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("saves when Enter is pressed in a field", async () => {
    const { onSubmit } = show();
    await user().type(dialog().getByLabelText("Name"), "Harbor{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("closes on Cancel", async () => {
    const { onClose, onSubmit } = show();
    await user().click(dialog().getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("closes on Escape", async () => {
    const { onClose } = show();
    await user().keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("can't be saved while a save is under way", () => {
    show({ pending: true });
    expect((dialog().getByRole("button", { name: "Save thing" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("saves once however quickly it's pressed twice, and can save again afterwards", async () => {
    const { onSubmit, finish } = slowSave();
    show({ onSubmit });
    const save = dialog().getByRole("button", { name: "Save thing" });
    await user().click(save);
    await user().click(save);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    finish();
    await user().click(save);
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("doesn't submit a form it was opened from", async () => {
    const outer = vi.fn((event: FormEvent) => event.preventDefault());
    const onSubmit = vi.fn<Submit>(async () => undefined);
    render(
      <form onSubmit={outer}>
        <FormDialog title="Add thing" submitLabel="Save thing" onClose={() => undefined} onSubmit={onSubmit}>
          <span>Inside</span>
        </FormDialog>
      </form>,
    );
    await user().click(dialog().getByRole("button", { name: "Save thing" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });
});
