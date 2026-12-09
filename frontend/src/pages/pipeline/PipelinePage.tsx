// The pipeline (spec 2.7, 4.6): totals, the stage bar and the board. Moves show at once and are saved in the
// background, one at a time; a move the server rejects goes back, with a message (PIPE-5, PIPE-6).
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { api, errorMessage } from "../../api/client";
import { keys, refreshAfterChange, usePipeline } from "../../api/hooks";
import type { Deal, DealDetail, Pipeline } from "../../api/types";
import { Button } from "../../components/Button";
import { PageHeader } from "../../components/layout/PageHeader";
import { LoadError, Loading } from "../../components/LoadState";
import { StageBar } from "../../components/StageBar";
import { useToast } from "../../components/Toasts";
import { formatMoney, plural } from "../../lib/format";
import { MoveQueue, openTotals, replay, type Move } from "../../lib/pipeline";
import type { Stage } from "../../lib/stages";
import { DealForm } from "../deals/DealForm";
import { Board } from "./Board";
import styles from "./Pipeline.module.css";

/** The queue of moves waiting to be saved, wired to the query cache. */
function useMoves(today: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const todayRef = useRef(today);
  todayRef.current = today;
  const [pending, setPending] = useState<Move[]>([]);
  const [queue] = useState(
    () =>
      new MoveQueue({
        today: () => todayRef.current ?? "",
        confirmed: () => queryClient.getQueryData<Pipeline>(keys.pipeline)?.deals ?? [],
        save: (move, at) =>
          api.post<DealDetail>(`/api/deals/${move.dealId}/move`, {
            stage: move.toStage,
            before_id: at.aboveId,
            after_id: at.belowId,
          }),
        saved: (deals) => {
          queryClient.setQueryData<Pipeline>(keys.pipeline, (old) => (old ? { ...old, deals } : old));
          // The server may also have set the close date or made the contact a customer.
          void refreshAfterChange(queryClient, { includePipeline: false });
        },
        changed: setPending,
        failed: (_move, deal, error) =>
          toastRef.current.error(`The move wasn't saved, so ${deal?.name ?? "the deal"} is back where it was. ${errorMessage(error)}`),
        idle: () => void queryClient.invalidateQueries({ queryKey: keys.pipeline }),
      }),
  );
  const add = useCallback(
    (move: Move) => {
      void queryClient.cancelQueries({ queryKey: keys.pipeline });
      queue.add(move);
    },
    [queryClient, queue],
  );
  return { pending, add };
}

export function PipelinePage() {
  const pipeline = usePipeline();
  const navigate = useNavigate();
  const today = pipeline.data?.today;
  const moves = useMoves(today);
  const [adding, setAdding] = useState<Stage | null>(null);

  const deals = useMemo(
    () => (pipeline.data ? replay(pipeline.data.deals, moves.pending, pipeline.data.today) : []),
    [pipeline.data, moves.pending],
  );
  const totals = useMemo(() => openTotals(deals), [deals]);
  const open = useCallback((deal: Deal) => navigate(`/deals/${deal.id}`), [navigate]);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Pipeline"
        eyebrow={pipeline.data ? `${plural(totals.all.count, "open deal")} · ${totals.late} late` : undefined}
        actions={
          <Button variant="primary" onClick={() => setAdding("new")}>
            <Plus size={16} aria-hidden="true" />
            Add deal
          </Button>
        }
      />
      {pipeline.isPending && <Loading what="the pipeline" />}
      {pipeline.isError && <LoadError error={pipeline.error} />}
      {pipeline.data && (
        <>
          <section className={styles.totals} aria-label="Open pipeline" data-testid="pipeline-totals">
            <p className={styles.totalsText}>
              Open pipeline <strong data-testid="open-value">{formatMoney(totals.all.value)}</strong>
              <span className={styles.totalsSub}> · expected </span>
              <strong data-testid="open-expected">{formatMoney(totals.all.expected)}</strong>
            </p>
            <StageBar stages={totals.byStage} slim />
          </section>
          <Board deals={deals} today={pipeline.data.today} onMove={moves.add} onAdd={setAdding} onOpen={open} />
        </>
      )}
      <DealForm open={adding !== null} onOpenChange={(o) => !o && setAdding(null)} stage={adding ?? "new"} />
    </div>
  );
}
