import { screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";

import { META, mockApi, user } from "../../test-utils";
import type { RecordKind } from "../queries";
import { Contacts } from "./Contacts";
import { Deals } from "./Deals";
import { Organizations } from "./Organizations";
import { address, contactRow, deal, organizationRow, renderPage, rowNames, switchableRead } from "./page-test-utils";

type TableCase = {
  word: string;
  kind: RecordKind;
  title: string;
  page: ReactElement;
  row: { id: number; name: string };
};

const CASES: TableCase[] = [
  {
    word: "organization",
    kind: "organizations",
    title: "Organizations",
    page: <Organizations />,
    row: organizationRow(),
  },
  { word: "contact", kind: "contacts", title: "Contacts", page: <Contacts />, row: contactRow() },
  { word: "deal", kind: "deals", title: "Deals", page: <Deals />, row: deal() },
];

const FORM_READS = {
  "GET /meta": META,
  "GET /organizations": [organizationRow()],
  "GET /contacts": [contactRow()],
  "GET /deals": [deal()],
};

function show(item: TableCase, rows: unknown) {
  const calls = mockApi({ ...FORM_READS, [`GET /${item.kind}`]: rows });
  renderPage(item.page, { path: `/${item.kind}`, at: `/${item.kind}` });
  return calls;
}

async function rowButton(item: TableCase, action: "Edit" | "Delete") {
  await screen.findByRole("link", { name: item.row.name });
  return screen.getByRole("button", { name: `${action} ${item.row.name}` });
}

describe.each(CASES)("the $title table", (item) => {
  it("lists the records, each linking to its page", async () => {
    show(item, [item.row]);
    expect(await screen.findByRole("heading", { level: 1, name: item.title })).toBeTruthy();
    const link = await screen.findByRole("link", { name: item.row.name });
    expect(link.getAttribute("href")).toBe(`/${item.kind}/${item.row.id}`);
  });

  it("opens a record when its row is clicked", async () => {
    show(item, [item.row]);
    await screen.findByRole("link", { name: item.row.name });
    await user().click(screen.getAllByRole("row")[1]);
    expect(address()).toBe(`/${item.kind}/${item.row.id}`);
  });

  it("invites the first record when there are none", async () => {
    show(item, []);
    expect(await screen.findByText(`No ${item.word}s yet. Add the first one.`)).toBeTruthy();
    const adds = screen.getAllByRole("button", { name: `Add ${item.word}` });
    await user().click(adds[adds.length - 1]);
    expect(await screen.findByRole("dialog", { name: `Add ${item.word}` })).toBeTruthy();
  });

  it("says so if the records can't be read, and can try again", async () => {
    const rows = switchableRead([item.row], true);
    show(item, rows.route);
    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    expect(screen.queryByText(`No ${item.word}s yet. Add the first one.`)).toBeNull();

    rows.mend();
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: item.row.name })).toBeTruthy();
  });

  it("opens an empty form from the Add button", async () => {
    show(item, [item.row]);
    await user().click(screen.getByRole("button", { name: `Add ${item.word}` }));
    const dialog = within(await screen.findByRole("dialog", { name: `Add ${item.word}` }));
    expect(((await dialog.findByLabelText("Name")) as HTMLInputElement).value).toBe("");
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("opens a row's form filled in from its Edit button", async () => {
    show(item, [item.row]);
    await user().click(await rowButton(item, "Edit"));
    const dialog = within(await screen.findByRole("dialog", { name: `Edit ${item.word}` }));
    expect(((await dialog.findByLabelText("Name")) as HTMLInputElement).value).toBe(item.row.name);
    expect(address()).toBe(`/${item.kind}`);
  });

  it("asks before deleting a row, and keeps it if cancelled", async () => {
    const calls = show(item, [item.row]);
    await user().click(await rowButton(item, "Delete"));
    const dialog = await screen.findByRole("alertdialog", { name: `Delete ${item.row.name}?` });
    await user().click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(rowNames()).toEqual([item.row.name]);
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });
});
