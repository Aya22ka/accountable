import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderWithProviders } from "../test/render";
import { ConfirmDelete, contactConsequences, dealConsequences, organizationConsequences } from "./ConfirmDelete";

describe("ConfirmDelete", () => {
  it("names the record, shows the impact counts and starts on Cancel", async () => {
    mockFetch({ "/api/organizations/7/delete-impact": { name: "Acme Corp", contacts_kept: 4, deals_kept: 3 } });
    const onConfirm = vi.fn();
    renderWithProviders(
      <ConfirmDelete kind="organization" id={7} name="Acme Corp" open onOpenChange={() => {}} onConfirm={onConfirm} />,
    );
    expect(screen.getByRole("alertdialog", { name: "Delete Acme Corp?" })).toBeInTheDocument();
    expect(
      await screen.findByText("Its 4 contacts and 3 deals will be kept and will no longer belong to an organization."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await waitFor(() => expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalled();
  });

  it("Cancel closes without deleting", async () => {
    mockFetch({ "/api/deals/3/delete-impact": { name: "X", stage_entries_deleted: 0, activities_deleted: 0, activities_kept: 0, customer_entries_kept: 0 } });
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    renderWithProviders(<ConfirmDelete kind="deal" id={3} name="X" open onOpenChange={onOpenChange} onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("describes what happens to a contact's linked records", () => {
    expect(
      contactConsequences({ name: "Ada", deals_kept: 2, activities_deleted: 3, activities_kept: 1, customer_entries_deleted: 1 }),
    ).toEqual([
      "Their 2 deals will be kept and will no longer have a main contact.",
      "3 activities logged only on them will be deleted.",
      "1 activity also linked to a deal will stay on the deal.",
      'Their "Became a customer" entry will be deleted.',
    ]);
    expect(
      contactConsequences({ name: "Ada", deals_kept: 0, activities_deleted: 0, activities_kept: 0, customer_entries_deleted: 0 }),
    ).toEqual(["They have no deals or activities, so nothing else changes."]);
  });

  it("describes what happens to a deal's linked records", () => {
    expect(
      dealConsequences({ name: "D", stage_entries_deleted: 4, activities_deleted: 2, activities_kept: 1, customer_entries_kept: 1 }),
    ).toEqual([
      "Its 4 stage changes and 2 activities will be deleted.",
      "1 activity also linked to a contact will stay on the contact.",
      'The "Became a customer" entry it led to will stay on the contact\'s timeline.',
    ]);
  });

  it("describes an organization with one contact and no deals", () => {
    expect(organizationConsequences({ name: "A", contacts_kept: 1, deals_kept: 0 })).toEqual([
      "Its 1 contact will be kept and will no longer belong to an organization.",
    ]);
    expect(organizationConsequences({ name: "A", contacts_kept: 0, deals_kept: 0 })).toEqual([
      "It has no contacts or deals, so nothing else changes.",
    ]);
  });
});
