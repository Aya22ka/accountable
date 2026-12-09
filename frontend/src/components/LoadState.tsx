import { CircleAlert } from "lucide-react";
import { ApiError, errorMessage } from "../api/client";
import { ButtonLink } from "./Button";
import { Panel } from "./Panel";

/** What a page shows while its data loads, or when it can't. */
export function Loading({ what }: { what: string }) {
  return (
    <p role="status" style={{ color: "var(--ink-muted)", padding: "8px 2px" }}>
      Loading {what}…
    </p>
  );
}

export function LoadError({ error, back }: { error: unknown; back?: { to: string; label: string } }) {
  const missing = error instanceof ApiError && error.status === 404;
  return (
    <Panel>
      <div role="alert" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <CircleAlert size={20} aria-hidden="true" style={{ color: "var(--raspberry-text)", flex: "none", marginTop: 1 }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
          <p>{errorMessage(error)}</p>
          {missing && back && <ButtonLink to={back.to}>{back.label}</ButtonLink>}
        </div>
      </div>
    </Panel>
  );
}
