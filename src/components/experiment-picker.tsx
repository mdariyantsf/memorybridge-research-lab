import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ExperimentRecord } from "@/engine/types";
import { formatDate } from "@/lib/format";

export function ExperimentPicker({
  records,
  value,
  onChange,
}: {
  records: ExperimentRecord[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-full sm:w-[26rem]" aria-label="Saved experiment">
        <SelectValue placeholder="Choose a saved experiment" />
      </SelectTrigger>
      <SelectContent>
        {records.map((r) => (
          <SelectItem key={r.id} value={r.id}>
            {r.spec.name} · {formatDate(r.createdAt)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
