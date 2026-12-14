import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";

import { queryDefaults } from "../../App";
import type { ContactDetail, ContactRow, Deal, OrganizationDetail, OrganizationRow } from "../queries";

export const SERVER_ERROR = { status: 500, body: { detail: "Something went wrong." } };
export const MISSING = { status: 404, body: { detail: "That record no longer exists." } };

/** A read that can be broken and mended while a test runs. */
export function switchableRead(body: unknown, broken = false) {
  const state = { broken };
  return {
    route: () => (state.broken ? SERVER_ERROR : { body }),
    break: () => {
      state.broken = true;
    },
    mend: () => {
      state.broken = false;
    },
  };
}

function Address() {
  const location = useLocation();
  return <output aria-label="Address">{`${location.pathname}${location.search}`}</output>;
}

/** Renders a page at an address, as the app's router would, and shows where the app has gone. */
export function renderPage(page: ReactElement, { path, at }: { path: string; at: string }) {
  const client = new QueryClient({ defaultOptions: queryDefaults });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path={path} element={page} />
          <Route path="*" element={<p>Another page</p>} />
        </Routes>
        <Address />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

export function address() {
  // Hidden from the accessibility tree while a dialog is open, but still there.
  return screen.getByRole("status", { name: "Address", hidden: true }).textContent;
}

export function emptyTimeline(kind: string, id: number) {
  return { [`GET /${kind}/${id}/timeline?limit=50&offset=0`]: { entries: [], total: 0 } };
}

export function deal(extra: Partial<Deal> = {}): Deal {
  return {
    id: 5,
    name: "Annual support",
    organization_id: 1,
    organization_name: "Harbor & Pine",
    main_contact_id: 11,
    main_contact_name: "Sam Carter",
    stage: "proposal",
    value: 36000,
    probability: 40,
    expected_revenue: 14400,
    close_date: "2999-12-18",
    position: 0,
    ...extra,
  };
}

export function contactDetail(extra: Partial<ContactDetail> = {}): ContactDetail {
  return {
    id: 11,
    name: "Sam Carter",
    email: "sam@harborpine.com",
    phone: "555-0100",
    job_title: "Buyer",
    organization_id: 1,
    organization_name: "Harbor & Pine",
    status: "qualified",
    deals: [],
    ...extra,
  };
}

export function contactRow(extra: Partial<ContactRow> = {}): ContactRow {
  return {
    id: 11,
    name: "Sam Carter",
    email: "sam@harborpine.com",
    phone: "555-0100",
    job_title: "Buyer",
    organization_id: 1,
    organization_name: "Harbor & Pine",
    status: "qualified",
    last_activity: null,
    ...extra,
  };
}

export function organizationDetail(extra: Partial<OrganizationDetail> = {}): OrganizationDetail {
  return {
    id: 1,
    name: "Harbor & Pine",
    website: "https://harborpine.com",
    industry: "Furniture",
    notes: null,
    contacts: [],
    deals: [],
    ...extra,
  };
}

export function organizationRow(extra: Partial<OrganizationRow> = {}): OrganizationRow {
  return {
    id: 1,
    name: "Harbor & Pine",
    website: null,
    industry: null,
    notes: null,
    contact_count: 0,
    open_deal_count: 0,
    open_value: 0,
    last_activity: null,
    ...extra,
  };
}

/** The table's rows below its headings, each as the text of its cells. */
export function tableRows(): (string | null)[][] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    );
}

/** The first column of the table, which names each row. */
export function rowNames(): (string | null)[] {
  return tableRows().map((cells) => cells[0]);
}
