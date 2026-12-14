import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PageHeader } from "./PageHeader";

describe("a page header", () => {
  it("heads the page with its title", () => {
    render(<PageHeader title="Organizations" />);
    expect(screen.getByRole("heading", { level: 1, name: "Organizations" })).toBeTruthy();
  });

  it("names the page in the browser's tab", async () => {
    render(<PageHeader title="Pipeline" />);
    await waitFor(() => expect(document.title).toBe("Pipeline | Accountable"));
  });

  it("holds what's given beside the title", () => {
    render(
      <PageHeader title="Pipeline" baseline>
        <span>Open pipeline $1,240,000</span>
      </PageHeader>,
    );
    expect(screen.getByText("Open pipeline $1,240,000")).toBeTruthy();
  });
});
