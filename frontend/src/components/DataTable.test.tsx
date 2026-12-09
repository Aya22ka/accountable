import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../test/render";
import { DataTable, type Column } from "./DataTable";

interface Person {
  id: number;
  name: string;
  city: string;
  score: number;
  last: string | null;
}

const columns: Column<Person>[] = [
  { id: "name", header: "Name", value: (p) => p.name, searchable: true },
  { id: "city", header: "City", value: (p) => p.city, searchable: true },
  { id: "score", header: "Score", value: (p) => p.score, align: "right" },
  { id: "last", header: "Last activity", value: (p) => p.last, descFirst: true },
];

const few: Person[] = [
  { id: 1, name: "Ada Smith", city: "London", score: 30, last: "2026-12-01T10:00:00Z" },
  { id: 2, name: "bob jones", city: "Paris", score: 5, last: null },
  { id: 3, name: "Cy Twombly", city: "Smithfield", score: 100, last: "2026-11-01T10:00:00Z" },
];

function many(count: number): Person[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Person ${String(i + 1).padStart(3, "0")}`,
    city: "Town",
    score: i,
    last: null,
  }));
}

function renderTable(rows: Person[], route = "/people", empty?: React.ReactNode) {
  const onOpen = vi.fn();
  const view = renderWithProviders(
    <DataTable rows={rows} columns={columns} noun={{ one: "person", many: "people" }} label="People" onOpen={onOpen} empty={empty} defaultSort={{ id: "name", desc: false }} />,
    { route },
  );
  return { ...view, onOpen };
}

function names() {
  const table = screen.getByRole("table", { name: "People" });
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);
}

const location = () => screen.getByTestId("location").textContent;

describe("DataTable", () => {
  it("searches across text columns, ignoring case", async () => {
    renderTable(few);
    await userEvent.type(screen.getByRole("searchbox", { name: "Search people" }), "SMITH");
    expect(names()).toEqual(["Ada Smith", "Cy Twombly"]);
    expect(location()).toBe("/people?q=SMITH");
  });

  it("doesn't search number columns", async () => {
    renderTable(few);
    await userEvent.type(screen.getByRole("searchbox"), "100");
    expect(screen.getByText('No people match "100"')).toBeInTheDocument();
  });

  it("sorts by a heading and reverses on a second click", async () => {
    renderTable(few);
    expect(names()).toEqual(["Ada Smith", "bob jones", "Cy Twombly"]);
    const score = screen.getByRole("button", { name: /Score/ });
    await userEvent.click(score);
    expect(names()).toEqual(["bob jones", "Ada Smith", "Cy Twombly"]);
    expect(screen.getByRole("columnheader", { name: /Score/ })).toHaveAttribute("aria-sort", "ascending");
    await userEvent.click(score);
    expect(names()).toEqual(["Cy Twombly", "Ada Smith", "bob jones"]);
    expect(screen.getByRole("columnheader", { name: /Score/ })).toHaveAttribute("aria-sort", "descending");
    expect(location()).toBe("/people?sort=-score");
  });

  it("puts records without a last activity last, whichever way it's sorted", async () => {
    renderTable(few);
    const last = screen.getByRole("button", { name: /Last activity/ });
    await userEvent.click(last);
    expect(names()).toEqual(["Ada Smith", "Cy Twombly", "bob jones"]);
    await userEvent.click(last);
    expect(names()).toEqual(["Cy Twombly", "Ada Smith", "bob jones"]);
  });

  it("shows 50 rows a page with the count, and pages", async () => {
    renderTable(many(120));
    expect(names()).toHaveLength(50);
    expect(screen.getByTestId("table-count")).toHaveTextContent("1–50 of 120");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByTestId("table-count")).toHaveTextContent("51–100 of 120");
    expect(names()[0]).toBe("Person 051");
    expect(location()).toBe("/people?page=2");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(names()).toHaveLength(20);
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("reads its state from the URL", () => {
    renderTable(many(120), "/people?q=Person%2000&sort=-name&page=1");
    expect(names()).toEqual(["Person 009", "Person 008", "Person 007", "Person 006", "Person 005", "Person 004", "Person 003", "Person 002", "Person 001"]);
    expect(screen.getByRole("searchbox")).toHaveValue("Person 00");
  });

  it("reads the page from the URL", () => {
    renderTable(many(120), "/people?page=3");
    expect(screen.getByTestId("table-count")).toHaveTextContent("101–120 of 120");
  });

  it("goes back to the first page when the search changes", async () => {
    renderTable(many(120), "/people?page=2");
    await userEvent.type(screen.getByRole("searchbox"), "1");
    expect(location()).toBe("/people?q=1");
    expect(screen.getByTestId("table-count")).toHaveTextContent(/^1–/);
  });

  it("says when nothing matches", async () => {
    renderTable(few);
    await userEvent.type(screen.getByRole("searchbox"), "zzz");
    expect(screen.getByText('No people match "zzz"')).toBeInTheDocument();
    expect(screen.getByTestId("table-count")).toHaveTextContent("0 of 0");
  });

  it("shows the empty state when there are no records", () => {
    renderTable([], "/people", <p>No people yet.</p>);
    expect(screen.getByText("No people yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("opens a record when its row is clicked", async () => {
    const { onOpen } = renderTable(few);
    await userEvent.click(screen.getByText("Paris"));
    expect(onOpen).toHaveBeenCalledWith(few[1]);
  });
});
