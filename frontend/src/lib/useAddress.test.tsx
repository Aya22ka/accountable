import { render, screen } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { Link, MemoryRouter, useLocation } from "react-router";
import { describe, expect, it } from "vitest";

import { user } from "../test-utils";
import { useAddress, type AddressChange } from "./useAddress";

type Update = (change: AddressChange) => void;
type Follow = { landed: string; change: AddressChange };

const set = (key: string, value: string) => (next: URLSearchParams) => next.set(key, value);

/**
 * Makes one more change the moment a given address lands, the way a second
 * keystroke can arrive while the first one's address is still landing.
 */
function ChangeWhenLanded({ landed, change, update }: Follow & { update: Update }) {
  const { search } = useLocation();
  useLayoutEffect(() => {
    if (search === `?${landed}`) update(change);
  }, [search, landed, change, update]);
  return null;
}

function Page({ follow }: { follow?: Follow }) {
  const { update } = useAddress();
  return (
    <>
      <output data-testid="address">{useLocation().search}</output>
      <button type="button" onClick={() => update(set("q", "h"))}>
        Search
      </button>
      <button type="button" onClick={() => update(set("sort", "name"))}>
        Sort
      </button>
      <button
        type="button"
        onClick={() => {
          update(set("q", "harbor"));
          update(set("sort", "name"));
        }}
      >
        Search and sort
      </button>
      <Link to="/things?sort=value">By value</Link>
      {follow && <ChangeWhenLanded {...follow} update={update} />}
    </>
  );
}

function show(start = "/things", follow?: Follow) {
  render(
    <MemoryRouter initialEntries={[start]}>
      <Page follow={follow} />
    </MemoryRouter>,
  );
}

function address() {
  return screen.getByTestId("address").textContent;
}

async function press(name: string) {
  await user().click(screen.getByRole(name === "By value" ? "link" : "button", { name }));
}

describe("the address's settings", () => {
  it("change one at a time", async () => {
    show();
    await press("Search");
    expect(address()).toBe("?q=h");
  });

  it("build on each other when made before the page redraws", async () => {
    show();
    await press("Search and sort");
    expect(address()).toBe("?q=harbor&sort=name");
  });

  it("keep a newer change when an older one lands after it was made", async () => {
    show("/things", { landed: "q=h", change: set("q", "ha") });
    await press("Search");
    expect(address()).toBe("?q=ha");
    await press("Sort");
    expect(address()).toBe("?q=ha&sort=name");
  });

  it("start again from an address reached by a link, or Back and Forward", async () => {
    show("/things?q=harbor");
    await press("By value");
    await press("Search");
    expect(address()).toBe("?sort=value&q=h");
  });
});
