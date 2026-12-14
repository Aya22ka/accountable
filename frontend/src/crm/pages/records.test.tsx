import { act, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";

import { META, mockApi, user } from "../../test-utils";
import type { RecordKind } from "../queries";
import { Contact } from "./Contact";
import { Deal } from "./Deal";
import { Organization } from "./Organization";
import {
  MISSING,
  address,
  contactDetail,
  deal,
  emptyTimeline,
  organizationDetail,
  renderPage,
  switchableRead,
} from "./page-test-utils";

type RecordCase = {
  word: string;
  section: string;
  kind: RecordKind;
  id: number;
  page: ReactElement;
  record: { name: string };
  impact: unknown;
};

const CASES: RecordCase[] = [
  {
    word: "organization",
    section: "Organizations",
    kind: "organizations",
    id: 1,
    page: <Organization />,
    record: organizationDetail(),
    impact: { contacts: 0, deals: 0 },
  },
  {
    word: "contact",
    section: "Contacts",
    kind: "contacts",
    id: 11,
    page: <Contact />,
    record: contactDetail(),
    impact: { deals: 0, activities: 0 },
  },
  {
    word: "deal",
    section: "Deals",
    kind: "deals",
    id: 5,
    page: <Deal />,
    record: deal(),
    impact: { activities: 0, stage_changes: 0, won: false, value: 0 },
  },
];

const LISTS = {
  "GET /meta": META,
  "GET /organizations": [{ id: 1, name: "Harbor & Pine" }],
  "GET /contacts": [{ id: 11, name: "Sam Carter", organization_id: 1, organization_name: "Harbor & Pine" }],
};

function show(item: RecordCase, routes: Record<string, unknown>, at = `/${item.kind}/${item.id}`) {
  const calls = mockApi({ ...LISTS, ...emptyTimeline(item.kind, item.id), ...routes });
  const view = renderPage(item.page, { path: `/${item.kind}/:id`, at });
  return { calls, ...view };
}

function title(name: string) {
  return screen.findByRole("heading", { level: 1, name });
}

describe.each(CASES)("the $word page", (item) => {
  const read = `GET /${item.kind}/${item.id}`;
  const gone = `This ${item.word} no longer exists`;

  it("says the record no longer exists for an address that couldn't be one", async () => {
    const { calls } = show(item, {}, `/${item.kind}/abc`);
    expect(await title(gone)).toBeTruthy();
    expect(screen.getByRole("link", { name: `Back to ${item.section}` }).getAttribute("href")).toBe(`/${item.kind}`);
    expect(calls.some((call) => call.path.startsWith(`/${item.kind}/`))).toBe(false);
  });

  it("says the record no longer exists once it's been deleted", async () => {
    show(item, { [read]: () => MISSING });
    expect(await title(gone)).toBeTruthy();
    expect(screen.getByRole("link", { name: `Back to ${item.section}` })).toBeTruthy();
  });

  it("says so if the record can't be read, and can try again", async () => {
    const record = switchableRead(item.record, true);
    show(item, { [read]: record.route });
    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();

    record.mend();
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await title(item.record.name)).toBeTruthy();
    expect(screen.queryByText("Couldn't load this.")).toBeNull();
  });

  it("keeps the record showing if a later read fails, and can try again", async () => {
    const record = switchableRead(item.record);
    const { client } = show(item, { [read]: record.route });
    await title(item.record.name);

    record.break();
    await act(() => client.refetchQueries({ queryKey: [item.kind, item.id], exact: true }));
    expect(await screen.findByText("Couldn't refresh this, so it may be out of date.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: item.record.name })).toBeTruthy();

    record.mend();
    await user().click(screen.getAllByRole("button", { name: "Try again" })[0]);
    await waitFor(() => expect(screen.queryByText("Couldn't refresh this, so it may be out of date.")).toBeNull());
  });

  it("opens the edit form filled in with the record", async () => {
    show(item, { [read]: item.record });
    await title(item.record.name);
    await user().click(screen.getByRole("button", { name: "Edit" }));

    const dialog = await screen.findByRole("dialog", { name: `Edit ${item.word}` });
    expect((within(dialog).getByLabelText("Name") as HTMLInputElement).value).toBe(item.record.name);
    await user().click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("returns to the table after a delete", async () => {
    const { calls } = show(item, {
      [read]: item.record,
      [`GET /${item.kind}/${item.id}/delete-impact`]: item.impact,
      [`DELETE /${item.kind}/${item.id}`]: () => ({ status: 204, body: null }),
    });
    await title(item.record.name);
    await user().click(screen.getByRole("button", { name: "Delete" }));

    const dialog = await screen.findByRole("alertdialog", { name: `Delete ${item.record.name}?` });
    const confirm = within(dialog).getByRole("button", { name: `Delete ${item.word}` });
    await waitFor(() => expect(confirm.hasAttribute("disabled")).toBe(false));
    await user().click(confirm);

    await waitFor(() => expect(address()).toBe(`/${item.kind}`));
    expect(calls.some((call) => call.method === "DELETE")).toBe(true);
  });

  it("stays on the record when a delete is cancelled", async () => {
    const { calls } = show(item, {
      [read]: item.record,
      [`GET /${item.kind}/${item.id}/delete-impact`]: item.impact,
    });
    await title(item.record.name);
    await user().click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog");
    await user().click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(address()).toBe(`/${item.kind}/${item.id}`);
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });
});
