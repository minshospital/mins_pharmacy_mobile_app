import { assertPaise, type Paise } from "./money.ts";
import type { Invoice } from "./schemas.ts";

export interface ProformaLine {
  medicineId: string;
  name: string;
  quantity: number;
  unitPricePaise: Paise;
  gstRatePercent: number;
  inStock: boolean;
}

export interface ProformaTotals {
  subtotalPaise: Paise;
  gstIncludedPaise: Paise;
  deliveryFeePaise: Paise;
  totalPaise: Paise;
}

// Indian medicine MRPs already include GST, so GST is extracted from the price, not added on.
export function gstInside(amountPaise: Paise, ratePercent: number): Paise {
  return Math.round((amountPaise * ratePercent) / (100 + ratePercent));
}

export function calculateProforma(
  lines: readonly ProformaLine[],
  deliveryFeePaise: Paise,
): ProformaTotals {
  assertPaise(deliveryFeePaise);
  let subtotal = 0;
  let gst = 0;

  for (const line of lines) {
    if (!line.inStock) continue;
    const lineTotal = assertPaise(line.quantity * line.unitPricePaise);
    subtotal += lineTotal;
    gst += gstInside(lineTotal, line.gstRatePercent);
  }

  return {
    subtotalPaise: subtotal,
    gstIncludedPaise: gst,
    deliveryFeePaise,
    totalPaise: subtotal + deliveryFeePaise,
  };
}

export type InvoiceMismatch = { matches: true } | { matches: false; differencePaise: Paise };

// The invoice from the pharmacy software is compared with what the customer approved, before payment.
export function compareInvoiceToProforma(
  invoice: Invoice,
  proforma: ProformaTotals,
): InvoiceMismatch {
  const expected = proforma.subtotalPaise;
  if (invoice.totalPaise === expected) return { matches: true };
  return { matches: false, differencePaise: invoice.totalPaise - expected };
}

// A minimum of 0 means no minimum is set. The pharmacist is warned, never blocked.
export function belowMinimumOrder(totalPaise: Paise, minOrderPaise: Paise): boolean {
  return minOrderPaise > 0 && totalPaise < minOrderPaise;
}
