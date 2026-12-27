import type { ExperimentRecord } from "@/engine/types";
import { useHistory } from "@/state/history";

export function useSelectedRecord(id: string | undefined): {
  records: ExperimentRecord[];
  record: ExperimentRecord | undefined;
} {
  const records = useHistory();
  return { records, record: records.find((r) => r.id === id) ?? records[0] };
}

export const idSearch = (search: Record<string, unknown>): { id?: string } =>
  typeof search["id"] === "string" ? { id: search["id"] } : {};
