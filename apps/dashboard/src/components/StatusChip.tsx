import type { OrderState } from "@minshospital/shared";
import { STATUS_LABELS } from "@/lib/status-labels";
import { STATUS_TONES } from "@/lib/status-tone";

export function StatusChip({ status }: { status: OrderState }) {
  return <span className={`chip chip-${STATUS_TONES[status]}`}>{STATUS_LABELS[status]}</span>;
}
