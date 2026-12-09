// The dashboard (spec 2.10, 4.6 and mockup C).
import { useDashboard } from "../../api/hooks";
import { PageHeader } from "../../components/layout/PageHeader";
import { LoadError, Loading } from "../../components/LoadState";
import { Panel } from "../../components/Panel";
import { StageBar } from "../../components/StageBar";
import { ButtonLink } from "../../components/Button";
import { formatLongDate, formatMoney, plural } from "../../lib/format";
import styles from "./Dashboard.module.css";
import { FigureTiles } from "./FigureTiles";
import { FollowUpsPanel } from "./FollowUpsPanel";
import { Funnel } from "./Funnel";
import { RangePicker, useRange } from "./RangePicker";
import { RecentActivity } from "./RecentActivity";
import { RevenueChart } from "./RevenueChart";
import { WonLostChart } from "./WonLostChart";

export function DashboardPage() {
  const [range, setRange] = useRange();
  const dashboard = useDashboard(range);
  const data = dashboard.data;

  return (
    <>
      <PageHeader
        title="Dashboard"
        eyebrow={data ? formatLongDate(data.today) : undefined}
        actions={<RangePicker range={range} onChange={setRange} />}
      />
      {dashboard.isPending && <Loading what="the dashboard" />}
      {dashboard.isError && !data && <LoadError error={dashboard.error} />}
      {data && (
        <div
          style={{ display: "flex", flexDirection: "column", gap: 16 }}
          className={dashboard.isPlaceholderData ? styles.loadingVeil : undefined}
          aria-busy={dashboard.isPlaceholderData}
          data-testid="dashboard"
          data-range={data.range}
        >
          <FigureTiles data={data} />
          <Panel
            title="Open pipeline"
            subtitle={`${formatMoney(data.open_pipeline.value)} across ${plural(data.open_pipeline.count, "open deal")}, by stage`}
            action={
              <ButtonLink to="/pipeline" variant="ghost" size="small">
                View pipeline
              </ButtonLink>
            }
          >
            <StageBar
              stages={data.by_stage.map((s) => ({ stage: s.stage, count: s.count, value: s.value, expected: s.expected_revenue }))}
            />
          </Panel>
          <div className={styles.two}>
            <RevenueChart months={data.months} today={data.today} />
            <WonLostChart months={data.months} />
          </div>
          <div className={styles.three}>
            <Funnel data={data} />
            <FollowUpsPanel data={data} />
            <RecentActivity entries={data.recent} />
          </div>
        </div>
      )}
    </>
  );
}
