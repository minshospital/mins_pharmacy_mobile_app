"use server";

import {
  proformaErrorMessage,
  SendProformaInputSchema,
  transition,
  transitionErrorMessage,
} from "@minshospital/shared";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { logServerError } from "@/lib/log";
import { searchMedicines, type MedicineOption } from "@/lib/medicines";
import { DataError, getOrderStatus } from "@/lib/orders";

export type SearchResult =
  { ok: true; medicines: MedicineOption[] } | { ok: false; message: string };

const QuerySchema = z.string().trim().min(2).max(60);

export async function searchMedicinesAction(query: string): Promise<SearchResult> {
  const { supabase } = await requireStaff(["pharmacist"]);
  const parsed = QuerySchema.safeParse(query);
  if (!parsed.success) return { ok: true, medicines: [] };

  try {
    return { ok: true, medicines: await searchMedicines(supabase, parsed.data) };
  } catch (error) {
    logServerError("search_medicines", error instanceof DataError ? error.code : "unknown");
    return { ok: false, message: "Pharmacy stock could not be loaded. Please try again." };
  }
}

export interface SendProformaState {
  error?: string;
}

function parseLines(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function sendProforma(
  _prev: SendProformaState,
  formData: FormData,
): Promise<SendProformaState> {
  const { supabase, userId } = await requireStaff(["pharmacist"]);
  const parsed = SendProformaInputSchema.safeParse({
    orderId: formData.get("orderId"),
    lines: parseLines(formData.get("lines")),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "The proforma is not valid." };
  }
  const { orderId, lines } = parsed.data;

  const from = await getOrderStatus(supabase, orderId);
  if (!from) return { error: transitionErrorMessage("order_not_found") };
  const check = transition({
    orderId,
    from,
    to: "proforma_sent",
    actor: { id: userId, role: "pharmacist" },
    at: new Date(),
  });
  if (!check.ok) return { error: transitionErrorMessage(check.error.code) };

  const { error } = await supabase.rpc("send_proforma", {
    p_order_id: orderId,
    p_lines: lines.map((line) => ({
      medicine_id: line.medicineId,
      quantity: line.quantity,
      substitute_for: line.substituteFor ?? null,
    })),
  });
  if (error) {
    logServerError("send_proforma", error.message);
    return { error: proformaErrorMessage(error.message) };
  }

  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/queue");
  redirect(`/orders/${orderId}`);
}
