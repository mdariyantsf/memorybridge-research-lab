import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { buildJobs, makeRecord, validateSpec } from "@/engine/experiment";
import type { ExperimentSpec, RunConfig, RunResult } from "@/engine/types";
import type { WorkerMessage, WorkerRequest } from "@/engine/worker";
import { saveRecord } from "./history";

export type RunnerStatus = "idle" | "running" | "completed" | "cancelled" | "error";

export interface RunnerProgress {
  jobIndex: number;
  jobCount: number;
  config: RunConfig | null;
  taskIndex: number;
  epoch: number;
  loss: number | null;
  completedEpochs: number;
  totalEpochs: number;
}

export interface RunnerState {
  status: RunnerStatus;
  spec: ExperimentSpec | null;
  progress: RunnerProgress;
  error: string | null;
  recordId: string | null;
  durationMs: number | null;
}

interface RunnerContextValue {
  state: RunnerState;
  /** Starts an experiment. Returns validation errors; an empty list means it started. */
  start: (spec: ExperimentSpec) => string[];
  cancel: () => void;
}

const emptyProgress: RunnerProgress = {
  jobIndex: 0,
  jobCount: 0,
  config: null,
  taskIndex: 0,
  epoch: 0,
  loss: null,
  completedEpochs: 0,
  totalEpochs: 0,
};

const initial: RunnerState = {
  status: "idle",
  spec: null,
  progress: emptyProgress,
  error: null,
  recordId: null,
  durationMs: null,
};

const RunnerContext = createContext<RunnerContextValue | null>(null);

export function RunnerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<RunnerState>(initial);
  const workerRef = useRef<Worker | null>(null);

  const stopWorker = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  useEffect(() => stopWorker, [stopWorker]);

  const start = useCallback(
    (spec: ExperimentSpec): string[] => {
      if (workerRef.current) return ["An experiment is already running."];
      const errors = validateSpec(spec);
      if (errors.length > 0) return errors;
      const jobs = buildJobs(spec);
      const totalEpochs = jobs.reduce((s, j) => s + j.numTasks * j.epochs, 0);
      const results: (RunResult | undefined)[] = new Array<RunResult | undefined>(jobs.length);
      const startedAt = Date.now();

      let worker: Worker;
      try {
        worker = new Worker(new URL("../engine/worker.ts", import.meta.url), { type: "module" });
      } catch {
        return ["This browser could not start a background worker, so training cannot run here."];
      }
      workerRef.current = worker;
      setState({
        status: "running",
        spec,
        progress: { ...emptyProgress, jobCount: jobs.length, config: jobs[0] ?? null, totalEpochs },
        error: null,
        recordId: null,
        durationMs: null,
      });

      const fail = (message: string) => {
        stopWorker();
        setState((s) => ({ ...s, status: "error", error: message }));
      };

      worker.onmessage = (ev: MessageEvent<WorkerMessage>) => {
        const msg = ev.data;
        if (msg.type === "progress") {
          setState((s) =>
            s.status === "running"
              ? {
                  ...s,
                  progress: {
                    jobIndex: msg.jobIndex,
                    jobCount: jobs.length,
                    config: jobs[msg.jobIndex] ?? null,
                    taskIndex: msg.taskIndex,
                    epoch: msg.epoch,
                    loss: msg.loss,
                    completedEpochs: msg.completedEpochs,
                    totalEpochs: msg.totalEpochs,
                  },
                }
              : s,
          );
        } else if (msg.type === "result") {
          results[msg.jobIndex] = msg.result;
        } else if (msg.type === "error") {
          fail(msg.message);
        } else {
          stopWorker();
          const complete = results.filter((r): r is RunResult => r !== undefined);
          if (complete.length !== jobs.length) {
            setState((s) => ({
              ...s,
              status: "error",
              error: "The experiment ended before every training run reported a result. Nothing was saved.",
            }));
            return;
          }
          const durationMs = Date.now() - startedAt;
          const id = `exp_${startedAt.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
          const record = makeRecord(id, spec, complete, durationMs);
          const saveError = saveRecord(record);
          setState((s) =>
            saveError
              ? { ...s, status: "error", error: saveError }
              : {
                  ...s,
                  status: "completed",
                  recordId: id,
                  durationMs,
                  progress: { ...s.progress, completedEpochs: totalEpochs },
                },
          );
        }
      };
      worker.onerror = (ev) => {
        fail(ev.message || "The training worker stopped unexpectedly.");
      };
      const request: WorkerRequest = { type: "start", jobs };
      worker.postMessage(request);
      return [];
    },
    [stopWorker],
  );

  const cancel = useCallback(() => {
    if (!workerRef.current) return;
    stopWorker();
    setState((s) => ({ ...s, status: "cancelled" }));
  }, [stopWorker]);

  const value = useMemo(() => ({ state, start, cancel }), [state, start, cancel]);
  return <RunnerContext.Provider value={value}>{children}</RunnerContext.Provider>;
}

export function useRunner(): RunnerContextValue {
  const ctx = useContext(RunnerContext);
  if (!ctx) throw new Error("useRunner must be used inside RunnerProvider.");
  return ctx;
}
