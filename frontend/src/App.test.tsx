import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { AppRoutes, createQueryClient } from "./App";
import { ToastProvider } from "./components/Toasts";

function renderApp(route = "/") {
  // The shell is under test, not the pages: their requests stay pending and they show their loading state.
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <ToastProvider>
        <MemoryRouter initialEntries={[route]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("App shell", () => {
  it("links to the five sections in order, with the current one marked", () => {
    renderApp("/contacts");
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Dashboard", "Pipeline", "Deals", "Contacts", "Organizations"]);
    expect(within(nav).getByRole("link", { name: "Contacts" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
  });

  it("has a skip link first", async () => {
    renderApp("/");
    await userEvent.tab();
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveFocus();
  });

  it("shows a not-found page for unknown addresses", () => {
    renderApp("/nowhere");
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  });
});
