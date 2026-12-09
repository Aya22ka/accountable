import { ButtonLink } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/layout/PageHeader";
import { Panel } from "../components/Panel";

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <Panel>
        <EmptyState message="There's no page at this address." action={<ButtonLink to="/">Go to the dashboard</ButtonLink>} />
      </Panel>
    </>
  );
}
