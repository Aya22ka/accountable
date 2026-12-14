import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { user } from "../test-utils";
import { Detail, LinkedList, NONE, RecordColumns, RecordHeader, SidePanel } from "./RecordLayout";
import { StageChip, StatusChip } from "./StageChip";

describe("a record's header", () => {
  function show() {
    const handlers = { onEdit: vi.fn(), onDelete: vi.fn() };
    render(<RecordHeader title="Annual support" chips={<StageChip stage="proposal" />} {...handlers} />);
    return handlers;
  }

  it("shows the record's name and its chips", () => {
    show();
    expect(screen.getByRole("heading", { level: 1, name: "Annual support" })).toBeTruthy();
    expect(screen.getByText("Proposal")).toBeTruthy();
  });

  it("has Edit and Delete", async () => {
    const { onEdit, onDelete } = show();
    await user().click(screen.getByRole("button", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    await user().click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});

describe("a record's page", () => {
  it("puts the side panels beside the main content", () => {
    render(
      <RecordColumns side={<SidePanel title="Details">Side</SidePanel>}>
        <p>Main</p>
      </RecordColumns>,
    );
    expect(within(screen.getByRole("region", { name: "Details" })).getByText("Side")).toBeTruthy();
    expect(screen.getByText("Main")).toBeTruthy();
  });

  it("gives a side panel a heading and any action", () => {
    render(
      <SidePanel title="Contacts" action={<button type="button">Add contact</button>}>
        <p>Sam Carter</p>
      </SidePanel>,
    );
    const panel = within(screen.getByRole("region", { name: "Contacts" }));
    expect(panel.getByRole("heading", { level: 2, name: "Contacts" })).toBeTruthy();
    expect(panel.getByRole("button", { name: "Add contact" })).toBeTruthy();
  });

  it("lists details as labels and values, with None for a missing one", () => {
    render(
      <dl>
        <Detail label="Website">harborpine.com</Detail>
        <Detail label="Industry">{NONE}</Detail>
      </dl>,
    );
    const terms = screen.getAllByRole("term").map((term) => term.textContent);
    const values = screen.getAllByRole("definition").map((value) => value.textContent);
    expect(terms).toEqual(["Website", "Industry"]);
    expect(values).toEqual(["harborpine.com", "None"]);
  });
});

describe("a linked list", () => {
  it("links each item, with its hint and anything at its end", () => {
    render(
      <MemoryRouter>
        <LinkedList
          empty="No contacts yet."
          items={[
            { key: 1, to: "/contacts/1", name: "Sam Carter", hint: "Buyer", end: <StatusChip status="customer" /> },
            { key: 2, to: "/contacts/2", name: "Ada Park" },
          ]}
        />
      </MemoryRouter>,
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByRole("link", { name: "Sam Carter" }).getAttribute("href")).toBe("/contacts/1");
    expect(within(items[0]).getByText("Buyer")).toBeTruthy();
    expect(within(items[0]).getByText("Customer")).toBeTruthy();
    expect(items[1].textContent).toBe("Ada Park");
  });

  it("says when it's empty", () => {
    render(<LinkedList empty="No contacts yet." items={[]} />);
    expect(screen.getByText("No contacts yet.")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("the chips", () => {
  it.each([
    ["new", "New"],
    ["qualified", "Qualified"],
    ["proposal", "Proposal"],
    ["negotiation", "Negotiation"],
    ["won", "Won"],
    ["lost", "Lost"],
  ] as const)("name the %s stage %s", (stage, name) => {
    render(<StageChip stage={stage} />);
    expect(screen.getByText(name)).toBeTruthy();
  });

  it.each([
    ["lead", "Lead"],
    ["qualified", "Qualified"],
    ["customer", "Customer"],
  ] as const)("name the %s status %s", (status, name) => {
    render(<StatusChip status={status} />);
    expect(screen.getByText(name)).toBeTruthy();
  });
});
