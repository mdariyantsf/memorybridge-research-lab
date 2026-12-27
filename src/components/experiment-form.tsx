import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { buildJobs, defaultSpec, parseBudgets } from "@/engine/experiment";
import { METHOD_LABEL, METHODS, type ExperimentKind, type Method } from "@/engine/types";
import { useRunner } from "@/state/runner";
import { ErrorList, Field, NumField, Panel, toNumber } from "./lab-ui";

/** Configuration panel for a single lab run or a memory budget sweep. */
export function ExperimentForm({ kind }: { kind: ExperimentKind }) {
  const d = defaultSpec(kind);
  const { state, start } = useRunner();
  const running = state.status === "running";
  const [methods, setMethods] = useState<Method[]>(d.methods);
  const [budgets, setBudgets] = useState(d.budgets.join(", "));
  const [replicates, setReplicates] = useState(String(d.replicates));
  const [numTasks, setNumTasks] = useState(String(d.numTasks));
  const [epochs, setEpochs] = useState(String(d.epochs));
  const [lr, setLr] = useState(String(d.learningRate));
  const [seed, setSeed] = useState(String(d.seed));
  const [lambda, setLambda] = useState(String(d.ewcLambda));
  const [target, setTarget] = useState(String(d.retentionTarget * 100));
  const [threshold, setThreshold] = useState(String(d.cliffThreshold * 100));
  const [errors, setErrors] = useState<string[]>([]);

  const parsed = parseBudgets(budgets);
  const spec = {
    ...d,
    methods: METHODS.filter((m) => methods.includes(m)),
    budgets: parsed.budgets,
    replicates: toNumber(replicates),
    numTasks: toNumber(numTasks),
    epochs: toNumber(epochs),
    learningRate: toNumber(lr),
    seed: toNumber(seed),
    ewcLambda: toNumber(lambda),
    retentionTarget: toNumber(target) / 100,
    cliffThreshold: toNumber(threshold) / 100,
  };
  const runCount = parsed.error || !Number.isFinite(spec.replicates) ? 0 : buildJobs(spec).length;

  const onStart = () => {
    if (parsed.error) return setErrors([parsed.error]);
    setErrors(start(spec));
  };

  return (
    <Panel
      title="Configuration"
      description="Every method uses the same data, starting weights and batch order for a given seed."
    >
      <fieldset disabled={running} className="space-y-5">
        <div>
          <p className="mb-2 text-xs font-medium">Learning method</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {METHODS.map((m) => (
              <label key={m} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={methods.includes(m)}
                  disabled={running}
                  onCheckedChange={(c) =>
                    setMethods((prev) => (c === true ? [...prev, m] : prev.filter((x) => x !== m)))
                  }
                />
                {METHOD_LABEL[m]}
              </label>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            id="budgets"
            label={kind === "sweep" ? "Memory budgets (examples)" : "Memory budget (examples)"}
            hint={
              kind === "sweep"
                ? "Comma-separated. At least three are needed to look for a cliff."
                : "Replay: buffer size. EWC: examples used to estimate importance."
            }
          >
            <Input
              id="budgets"
              value={budgets}
              onChange={(e) => setBudgets(e.target.value)}
              className="num h-9"
            />
          </Field>
          <NumField id="tasks" label="Sequential tasks" value={numTasks} onChange={setNumTasks} hint="2 to 5" />
          <NumField id="epochs" label="Training epochs per task" value={epochs} onChange={setEpochs} />
          <NumField id="lr" label="Learning rate" value={lr} onChange={setLr} step="0.01" />
          <NumField id="seed" label="Random seed" value={seed} onChange={setSeed} />
          <NumField id="lambda" label="EWC regularization strength (λ)" value={lambda} onChange={setLambda} />
          <NumField id="target" label="Retention target (%)" value={target} onChange={setTarget} />
          <NumField
            id="replicates"
            label="Seeds per budget"
            value={replicates}
            onChange={setReplicates}
            hint="Two or more allow a noise check."
          />
          {kind === "sweep" ? (
            <NumField
              id="threshold"
              label="Cliff threshold (percentage points)"
              value={threshold}
              onChange={setThreshold}
            />
          ) : null}
        </div>
      </fieldset>
      <div className="mt-5 space-y-3">
        <ErrorList errors={errors} />
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={onStart} disabled={running}>
            {running ? "Experiment running…" : kind === "sweep" ? "Run cliff detection" : "Start experiment"}
          </Button>
          <p className="num text-xs text-muted-foreground">{runCount} training runs</p>
        </div>
      </div>
    </Panel>
  );
}
