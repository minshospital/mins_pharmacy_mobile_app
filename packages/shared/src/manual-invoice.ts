import { z } from "zod";
import { parseRupees, type Paise } from "./money.ts";
import { gstInside, type ProformaLine } from "./proforma.ts";
import { InvoiceSchema, type Invoice } from "./schemas.ts";

// What the pharmacist types when the pharmacy software cannot be read: the printed invoice,
// with amounts in rupees and the date as a calendar day in India.
const RupeesSchema = z.string().trim().min(1, "Enter an amount.").max(12);

export const ManualInvoiceLineInputSchema = z.object({
  medicineName: z.string().trim().min(1, "Enter the medicine name.").max(200),
  batch: z.string().trim().min(1, "Enter the batch number.").max(50),
  expiry: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expiry must be a month, like 2027-06."),
  quantity: z.coerce.number().int("Quantity must be a whole number.").min(1).max(999),
  unitPrice: RupeesSchema,
  gstRatePercent: z.coerce.number().min(0).max(28),
});
export type ManualInvoiceLineInput = z.infer<typeof ManualInvoiceLineInputSchema>;

export const ManualInvoiceInputSchema = z.object({
  invoiceNumber: z.string().trim().min(1, "Enter the invoice number.").max(64),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the invoice date."),
  lines: z.array(ManualInvoiceLineInputSchema).min(1, "Add at least one medicine.").max(100),
  cgst: RupeesSchema,
  sgst: RupeesSchema,
  igst: RupeesSchema,
});
export type ManualInvoiceInput = z.infer<typeof ManualInvoiceInputSchema>;

export type ManualInvoiceResult = { ok: true; invoice: Invoice } | { ok: false; message: string };

function rupeesOrFail(value: string, label: string): Paise | string {
  const paise = parseRupees(value);
  return paise === null ? `${label} is not a valid amount.` : paise;
}

// Midday IST keeps the stored UTC timestamp on the same calendar day the invoice shows.
function istDateToIso(day: string): string | null {
  const date = new Date(`${day}T12:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function buildManualInvoice(input: ManualInvoiceInput): ManualInvoiceResult {
  const invoiceDate = istDateToIso(input.invoiceDate);
  if (!invoiceDate) return { ok: false, message: "Enter the invoice date." };

  const lines = [];
  for (const [index, line] of input.lines.entries()) {
    const unitPricePaise = rupeesOrFail(line.unitPrice, `Price on line ${index + 1}`);
    if (typeof unitPricePaise === "string") return { ok: false, message: unitPricePaise };
    lines.push({
      medicineName: line.medicineName,
      batch: line.batch,
      expiry: line.expiry,
      quantity: line.quantity,
      unitPricePaise,
      gstRatePercent: line.gstRatePercent,
      lineTotalPaise: line.quantity * unitPricePaise,
    });
  }

  const taxes = { cgst: "CGST", sgst: "SGST", igst: "IGST" } as const;
  const taxPaise: Record<keyof typeof taxes, Paise> = { cgst: 0, sgst: 0, igst: 0 };
  for (const key of Object.keys(taxes) as (keyof typeof taxes)[]) {
    const paise = rupeesOrFail(input[key], taxes[key]);
    if (typeof paise === "string") return { ok: false, message: paise };
    taxPaise[key] = paise;
  }

  const totalPaise = lines.reduce((sum, line) => sum + line.lineTotalPaise, 0);
  if (taxPaise.cgst + taxPaise.sgst + taxPaise.igst > totalPaise) {
    return { ok: false, message: "GST cannot be more than the invoice total." };
  }

  const parsed = InvoiceSchema.safeParse({
    invoiceNumber: input.invoiceNumber,
    invoiceDate,
    lines,
    cgstPaise: taxPaise.cgst,
    sgstPaise: taxPaise.sgst,
    igstPaise: taxPaise.igst,
    totalPaise,
  });
  if (!parsed.success) return { ok: false, message: "Check the invoice details and try again." };
  return { ok: true, invoice: parsed.data };
}

export interface ManualInvoiceDraftLine {
  medicineName: string;
  quantity: number;
  unitPricePaise: Paise;
  gstRatePercent: number;
}

export interface ManualInvoiceDraft {
  lines: ManualInvoiceDraftLine[];
  // MRPs include GST, so this is the GST inside the total, split equally for an in-state sale.
  cgstPaise: Paise;
  sgstPaise: Paise;
}

// Starts the manual form from what the customer approved. Out-of-stock lines were not billed.
export function proformaToInvoiceDraft(lines: readonly ProformaLine[]): ManualInvoiceDraft {
  const billed = lines.filter((line) => line.inStock);
  const gstPaise = billed.reduce(
    (sum, line) => sum + gstInside(line.quantity * line.unitPricePaise, line.gstRatePercent),
    0,
  );
  const cgstPaise = Math.floor(gstPaise / 2);
  return {
    lines: billed.map((line) => ({
      medicineName: line.name,
      quantity: line.quantity,
      unitPricePaise: line.unitPricePaise,
      gstRatePercent: line.gstRatePercent,
    })),
    cgstPaise,
    sgstPaise: gstPaise - cgstPaise,
  };
}

// Shows paise in an editable rupee field ("30.50"), the format parseRupees reads back.
export function rupeesInput(paise: Paise): string {
  const rupees = Math.floor(paise / 100);
  const fraction = String(paise % 100).padStart(2, "0");
  return `${rupees}.${fraction}`;
}
