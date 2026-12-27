import { useSyncExternalStore } from "react";
import type { ExperimentRecord } from "@/engine/types";

/** Completed experiments, kept in this browser's local storage. */

const KEY = "memorybridge.experiments.v1";
const EMPTY: ExperimentRecord[] = [];
let cache: ExperimentRecord[] | null = null;
const listeners = new Set<() => void>();

function isRecord(v: unknown): v is ExperimentRecord {
  if (typeof v !== "object" || v === null) return false;
  const r = v as Partial<ExperimentRecord>;
  return (
    typeof r.id === "string" &&
    typeof r.createdAt === "string" &&
    typeof r.spec === "object" &&
    r.spec !== null &&
    Array.isArray(r.runs) &&
    r.runs.length > 0
  );
}

function load(): ExperimentRecord[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY;
    return parsed.filter(isRecord).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return EMPTY;
  }
}

function getSnapshot(): ExperimentRecord[] {
  if (cache === null) cache = load();
  return cache;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function write(next: ExperimentRecord[]): void {
  window.localStorage.setItem(KEY, JSON.stringify(next));
  cache = next;
  for (const l of listeners) l();
}

/** Returns an error message when the browser refuses to store the record. */
export function saveRecord(record: ExperimentRecord): string | null {
  try {
    write([record, ...getSnapshot().filter((r) => r.id !== record.id)]);
    return null;
  } catch {
    return "The experiment finished but could not be saved: this browser's local storage is full or unavailable. Delete older experiments in Experiment History and run it again.";
  }
}

export function deleteRecord(id: string): void {
  try {
    write(getSnapshot().filter((r) => r.id !== id));
  } catch {
    /* storage unavailable: nothing to delete */
  }
}

export function useHistory(): ExperimentRecord[] {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}
