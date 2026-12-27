import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { TASK_DEFS } from "@/engine/benchmark";
import { METHOD_LABEL } from "@/engine/types";
import { seconds } from "@/lib/format";
import { useRunner } from "@/state/runner";
import { Panel } from "./lab-ui";

const STATUS_TEXT = {
  idle: "Idle — no experiment running",
  running: "Training",
  completed: "Completed and saved",
  cancelled: "Stopped — nothing was saved",
  error: "Failed",
} as const;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/60 py-1.5 last:border-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="num text-right text-xs">{value}</dd>
    </div>
  );
}

export function RunStatus() {
  const { state, cancel } = useRunner();
  const { status, progress, spec } = state;
  const fraction =
    progress.totalEpochs > 0 ? (progress.completedEpochs / progress.totalEpochs) * 100 : 0;
  const cfg = progress.config;
  const running = status === "running";

  return (
    <Panel
      title="Training status"
      description="Progress counts training epochs actually completed by the background worker."
      actions={
        running ? (
          <Button size="sm" variant="destructive" onClick={cancel}>
            Stop experiment
          </Button>
        ) : null
      }
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium" role="status" data-testid="run-status">
          {STATUS_TEXT[status]}
        </p>
        <p className="num text-sm text-muted-foreground">
          {status === "idle" ? "—" : `${Math.floor(fraction)}%`}
        </p>
      </div>
      <Progress value={status === "idle" ? 0 : fraction} className="mt-3 h-2" />

      {status === "idle" ? (
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Set the configuration and start an experiment. The network trains in a background worker,
          so the page stays usable while it runs.
        </p>
      ) : (
        <dl className="mt-4">
          <Row
            label="Experiment"
            value={spec?.kind === "sweep" ? "Memory budget sweep" : "Single lab run"}
          />
          <Row
            label="Epochs completed"
            value={`${progress.completedEpochs.toLocaleString()} / ${progress.totalEpochs.toLocaleString()}`}
          />
          {running && cfg ? (
            <>
              <Row
                label="Training run"
                value={`${progress.jobIndex + 1} of ${progress.jobCount}`}
              />
              <Row label="Method" value={METHOD_LABEL[cfg.method]} />
              <Row label="Memory budget · seed" value={`${cfg.memoryBudget} · ${cfg.seed}`} />
              <Row
                label="Current task"
                value={`${progress.taskIndex + 1} of ${cfg.numTasks} — ${TASK_DEFS[progress.taskIndex]?.name ?? ""}`}
              />
              <Row label="Epoch" value={`${progress.epoch + 1} of ${cfg.epochs}`} />
              <Row
                label="Training loss"
                value={progress.loss === null ? "—" : progress.loss.toFixed(4)}
              />
            </>
          ) : null}
          {status === "completed" && state.durationMs !== null ? (
            <Row label="Compute time" value={seconds(state.durationMs)} />
          ) : null}
        </dl>
      )}

      {status === "error" && state.error ? (
        <p
          role="alert"
          className="mt-3 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs"
        >
          {state.error}
        </p>
      ) : null}

      {status === "completed" && state.recordId ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link to="/results" search={{ id: state.recordId }}>
              Open results
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/report" search={{ id: state.recordId }}>
              Research report
            </Link>
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}
