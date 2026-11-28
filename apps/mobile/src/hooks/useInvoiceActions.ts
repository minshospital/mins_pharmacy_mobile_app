import { useRef, useState } from "react";
import { Linking } from "react-native";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { codErrorMessage, INVOICE_URL_SECONDS } from "../lib/invoice-view";
import { supabase } from "../lib/supabase";

async function readCodError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    return codErrorMessage(await (error.context as Response).json().catch(() => null));
  }
  return "We could not reach the pharmacy. Check your connection and try again.";
}

export function useInvoiceActions(orderId: string, onDone: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A ref, not state, so a fast second tap is blocked before the re-render.
  const inFlight = useRef(false);

  async function run(action: () => Promise<string | null>): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      setError(await action());
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  // confirm-cod treats a repeat as success, so a retry after a dropped connection is safe.
  function confirmCod(): Promise<void> {
    return run(async () => {
      const { error: invokeError } = await supabase.functions.invoke("confirm-cod", {
        body: { orderId },
      });
      await onDone();
      return invokeError ? readCodError(invokeError) : null;
    });
  }

  function openPdf(pdfPath: string): Promise<void> {
    return run(async () => {
      const { data, error: signError } = await supabase.storage
        .from("invoices")
        .createSignedUrl(pdfPath, INVOICE_URL_SECONDS);
      if (signError || !data) return "We could not open the invoice. Please try again.";
      try {
        await Linking.openURL(data.signedUrl);
        return null;
      } catch {
        return "No app on this phone can open PDF files.";
      }
    });
  }

  return { confirmCod, openPdf, busy, error };
}
