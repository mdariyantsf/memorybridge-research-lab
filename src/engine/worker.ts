import { runContinual } from "./continual";
import type { RunConfig, RunResult } from "./types";

export type WorkerRequest = { type: "start"; jobs: RunConfig[] };

export type WorkerMessage =
  | {
      type: "progress";
      jobIndex: number;
      taskIndex: number;
      epoch: number;
      loss: number;
      completedEpochs: number;
      totalEpochs: number;
    }
  | { type: "result"; jobIndex: number; result: RunResult }
  | { type: "done" }
  | { type: "error"; message: string };

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerMessage) => void;
};

ctx.onmessage = (ev) => {
  if (ev.data.type !== "start") return;
  const jobs = ev.data.jobs;
  try {
    const totalEpochs = jobs.reduce((s, j) => s + j.numTasks * j.epochs, 0);
    let completedEpochs = 0;
    let lastPost = 0;
    jobs.forEach((config, jobIndex) => {
      const result = runContinual(config, (p) => {
        completedEpochs++;
        const now = Date.now();
        const jobFinished = p.taskIndex === config.numTasks - 1 && p.epoch === config.epochs - 1;
        if (now - lastPost >= 40 || jobFinished) {
          lastPost = now;
          ctx.postMessage({
            type: "progress",
            jobIndex,
            taskIndex: p.taskIndex,
            epoch: p.epoch,
            loss: p.loss,
            completedEpochs,
            totalEpochs,
          });
        }
      });
      ctx.postMessage({ type: "result", jobIndex, result });
    });
    ctx.postMessage({ type: "done" });
  } catch (err) {
    ctx.postMessage({
      type: "error",
      message: err instanceof Error ? err.message : "Training failed for an unknown reason.",
    });
  }
};
