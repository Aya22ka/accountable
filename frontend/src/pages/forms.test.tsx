// Form tests: required fields, limits, labels, errors next to their fields, and the special cases.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ActivityForm } from "../components/ActivityForm";
import { mockFetch, renderWithProviders } from "../test/render";
import { ContactForm } from "./contacts/ContactForm";
import { DealForm } from "./deals/DealForm";
import { OrganizationForm } from "./organizations/OrganizationForm";

const organizations = [
  { id: 1, name: "Acme Corp", industry: "Software", website: null, notes: null, contact_count: 1, open_deal_count: 0, open_pipeline: 0, last_activity_at: null, created_at: "", updated_at: "" },
];
const contacts = [
  { id: 5, name: "Ada Lovelace", organization_id: 1, organization_name: "Acme Corp", status: "lead", email: null, phone: null, job_title: null, last_activity_at: null, created_at: "", updated_at: "" },
];

function mockApi(onPost?: (body: unknown) => unknown) {
  return mockFetch({
    "/api/organizations": (init?: RequestInit) => (init?.method === "POST" ? onPost?.(JSON.parse(String(init.body))) : organizations),
    "/api/contacts": (init?: RequestInit) => (init?.method === "POST" ? onPost?.(JSON.parse(String(init.body))) : contacts),
    "/api/deals": (init?: RequestInit) => onPost?.(JSON.parse(String(init?.body))),
    "/api/activities": (init?: RequestInit) => onPost?.(JSON.parse(String(init?.body))),
    "/api/today": { today: "2026-12-09" },
  });
}

/** Checks a field has a visible label and its error is linked to it. */
function expectErrorOn(label: RegExp | string, message: string) {
  const field = screen.getByLabelText(label);
  expect(field).toHaveAttribute("aria-invalid", "true");
  const describedBy = field.getAttribute("aria-describedby") ?? "";
  const error = document.getElementById(describedBy.split(" ")[0]);
  expect(error).toHaveTextContent(message);
}

describe("OrganizationForm", () => {
  it("labels every field and requires a name", async () => {
    mockApi();
    renderWithProviders(<OrganizationForm open onOpenChange={() => {}} />);
    for (const label of [/^Name/, "Website", /^Industry/, "Notes"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.getByText("Required")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expectErrorOn(/^Name/, "Enter a name");
  });

  it("saves a new organization", async () => {
    const posted: unknown[] = [];
    mockApi((body) => {
      posted.push(body);
      return { ...organizations[0], id: 2, name: "Globex" };
    });
    const onOpenChange = vi.fn();
    renderWithProviders(<OrganizationForm open onOpenChange={onOpenChange} />);
    await userEvent.type(screen.getByLabelText(/^Name/), "Globex");
    await userEvent.type(screen.getByLabelText(/^Industry/), "Retail");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(posted).toEqual([{ name: "Globex", website: null, industry: "Retail", notes: null }]);
  });
});

describe("ContactForm", () => {
  it("labels every field, requires a name and checks the email", async () => {
    mockApi();
    renderWithProviders(<ContactForm open onOpenChange={() => {}} />);
    for (const label of [/^Name/, "Email", "Phone", "Job title", "Organization", /^Status/]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByLabelText(/^Status/)).toHaveTextContent("Lead");
    await userEvent.type(screen.getByLabelText("Email"), "not an email");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expectErrorOn(/^Name/, "Enter a name");
    expectErrorOn("Email", "Enter an email address");
  });
});

describe("DealForm", () => {
  it("labels every field and requires name, value and close date", async () => {
    mockApi();
    renderWithProviders(<DealForm open onOpenChange={() => {}} />);
    for (const label of [/^Name/, "Organization", "Main contact", /^Stage/, /^Close date/, /^Value in USD/, /^Probability of close/]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    await userEvent.clear(screen.getByLabelText(/^Close date/));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expectErrorOn(/^Name/, "Enter a name");
    expectErrorOn(/^Value in USD/, "Enter a value in US dollars");
    expectErrorOn(/^Close date/, "Enter a close date");
  });

  it("limits the value and the probability", async () => {
    mockApi();
    renderWithProviders(<DealForm open onOpenChange={() => {}} />);
    await userEvent.type(screen.getByLabelText(/^Name/), "Deal");
    await userEvent.type(screen.getByLabelText(/^Value in USD/), "-5");
    const probability = screen.getByLabelText(/^Probability of close/);
    await userEvent.clear(probability);
    await userEvent.type(probability, "120");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expectErrorOn(/^Value in USD/, "Value can't be less than zero");
    expectErrorOn(/^Probability of close/, "Probability must be between 0 and 100");
    await userEvent.clear(screen.getByLabelText(/^Value in USD/));
    await userEvent.type(screen.getByLabelText(/^Value in USD/), "12.50");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expectErrorOn(/^Value in USD/, "Enter whole dollars");
  });

  it("preselects the stage when adding from a pipeline column, with its usual probability", async () => {
    const posted: Record<string, unknown>[] = [];
    mockApi((body) => {
      posted.push(body as Record<string, unknown>);
      return { id: 9 };
    });
    renderWithProviders(<DealForm open onOpenChange={() => {}} stage="proposal" />);
    expect(screen.getByLabelText(/^Stage/)).toHaveTextContent("Proposal");
    expect(screen.getByLabelText(/^Probability of close/)).toHaveValue("50");
    await userEvent.type(screen.getByLabelText(/^Name/), "From the board");
    await userEvent.type(screen.getByLabelText(/^Value in USD/), "48,000");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({ name: "From the board", stage: "proposal", value: 48000, probability: 50 });
    expect(posted[0].close_date).toBe("2027-01-08");
  });

  it("a new deal in Won or Lost closes today, unless a close date is typed", async () => {
    const posted: Record<string, unknown>[] = [];
    mockApi((body) => {
      posted.push(body as Record<string, unknown>);
      return { id: 9 };
    });
    const { unmount } = renderWithProviders(<DealForm open onOpenChange={() => {}} stage="won" />);
    await waitFor(() => expect(screen.getByLabelText(/^Close date/)).toHaveValue("2026-12-09"));
    await userEvent.type(screen.getByLabelText(/^Name/), "Won on the board");
    await userEvent.type(screen.getByLabelText(/^Value in USD/), "10000");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({ stage: "won", close_date: "2026-12-09" });
    unmount();

    // Choosing Lost in the form moves the default to today as well; back to an open stage, 30 days ahead.
    renderWithProviders(<DealForm open onOpenChange={() => {}} />);
    await waitFor(() => expect(screen.getByLabelText(/^Close date/)).toHaveValue("2027-01-08"));
    await userEvent.click(screen.getByLabelText(/^Stage/));
    await userEvent.click(screen.getByRole("option", { name: "Lost" }));
    expect(screen.getByLabelText(/^Close date/)).toHaveValue("2026-12-09");
    await userEvent.click(screen.getByLabelText(/^Stage/));
    await userEvent.click(screen.getByRole("option", { name: "Qualified" }));
    expect(screen.getByLabelText(/^Close date/)).toHaveValue("2027-01-08");

    // A date typed by hand stays when the stage changes.
    await userEvent.clear(screen.getByLabelText(/^Close date/));
    await userEvent.type(screen.getByLabelText(/^Close date/), "2026-11-30");
    await userEvent.click(screen.getByLabelText(/^Stage/));
    await userEvent.click(screen.getByRole("option", { name: "Won" }));
    expect(screen.getByLabelText(/^Close date/)).toHaveValue("2026-11-30");
  });

  it("shows a server error next to its field", async () => {
    mockFetch({
      "/api/organizations": organizations,
      "/api/contacts": contacts,
      "/api/today": { today: "2026-12-09" },
    });
    const fetchMock = vi.mocked(globalThis.fetch);
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input) === "/api/deals"
        ? new Response(JSON.stringify({ detail: "That organization no longer exists", field: "organization_id" }), { status: 422 })
        : original(input, init),
    );
    renderWithProviders(<DealForm open onOpenChange={() => {}} />);
    await userEvent.type(screen.getByLabelText(/^Name/), "Deal");
    await userEvent.type(screen.getByLabelText(/^Value in USD/), "100");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expectErrorOn("Organization", "That organization no longer exists"));
  });
});

describe("ActivityForm", () => {
  it("labels every field and requires a description", async () => {
    mockApi();
    renderWithProviders(<ActivityForm open onOpenChange={() => {}} contactId={5} />);
    for (const label of [/^Type/, /^When/, /^Description/, /^Follow-up date/]) expect(screen.getByLabelText(label)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Log activity" }));
    expectErrorOn(/^Description/, "Enter a description");
  });

  it("shows Done only when there's a follow-up date", async () => {
    mockApi();
    renderWithProviders(<ActivityForm open onOpenChange={() => {}} contactId={5} />);
    expect(screen.queryByRole("checkbox", { name: "Done" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Follow-up date/), "2026-12-12");
    expect(screen.getByRole("checkbox", { name: "Done" })).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(/^Follow-up date/));
    expect(screen.queryByRole("checkbox", { name: "Done" })).not.toBeInTheDocument();
  });

  it("offers only the contact's own deals to link", async () => {
    mockApi();
    renderWithProviders(
      <ActivityForm
        open
        onOpenChange={() => {}}
        contactId={5}
        contactDeals={[
          { id: 1, name: "Acme renewal" },
          { id: 2, name: "Acme pilot" },
        ]}
      />,
    );
    await userEvent.click(screen.getByLabelText(/^Deal/));
    const list = await screen.findByRole("listbox");
    expect(within(list).getAllByRole("option").map((o) => o.textContent)).toEqual(["No deal", "Acme renewal", "Acme pilot"]);
  });

  it("logs an activity on a deal with its type and follow-up", async () => {
    const posted: Record<string, unknown>[] = [];
    mockApi((body) => {
      posted.push(body as Record<string, unknown>);
      return { id: 1 };
    });
    const onOpenChange = vi.fn();
    renderWithProviders(<ActivityForm open onOpenChange={onOpenChange} dealId={3} />);
    expect(screen.queryByLabelText(/^Deal/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Description/), "Sent pricing");
    await userEvent.type(screen.getByLabelText(/^Follow-up date/), "2026-12-12");
    await userEvent.click(screen.getByRole("button", { name: "Log activity" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(posted[0]).toMatchObject({ type: "note", description: "Sent pricing", follow_up_date: "2026-12-12", done: false, deal_id: 3, contact_id: null });
  });
});
