import { useCallback, useEffect, useState } from "react";
import * as Crypto from "expo-crypto";
import { showsDeliveryCode } from "../lib/delivery-code";
import { showsInvoice } from "../lib/invoice-view";
import type { OrderEventView } from "../lib/order-status";
import { supabase } from "../lib/supabase";

export type ProformaLineView = {
  id: string;
  name: string;
  quantity: number;
  unitPricePaise: number;
  inStock: boolean;
  substituteFor: string | null;
};

export type ProformaView = {
  id: string;
  version: number;
  subtotalPaise: number;
  gstIncludedPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
  lines: ProformaLineView[];
};

export type OrderDetail = { id: string; status: string; createdAt: string };

export type InvoiceView = {
  invoiceNumber: string;
  invoiceDate: string;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  pdfPath: string | null;
};

async function loadInvoice(orderId: string): Promise<InvoiceView | null> {
  const { data, error } = await supabase
    .from("invoices")
    .select(
      "invoice_number, invoice_date, cgst_paise, sgst_paise, igst_paise, total_paise, pdf_path",
    )
    .eq("order_id", orderId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    invoiceNumber: data.invoice_number,
    invoiceDate: data.invoice_date,
    cgstPaise: Number(data.cgst_paise),
    sgstPaise: Number(data.sgst_paise),
    igstPaise: Number(data.igst_paise),
    totalPaise: Number(data.total_paise),
    pdfPath: data.pdf_path,
  };
}

async function loadDeliveryCode(orderId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("delivery_otp_codes")
    .select("code")
    .eq("order_id", orderId)
    .maybeSingle();
  if (error) throw error;
  return data?.code ?? null;
}

async function loadLatestProforma(orderId: string): Promise<ProformaView | null> {
  const { data: proforma, error } = await supabase
    .from("proformas")
    .select("id, version, subtotal_paise, gst_included_paise, delivery_fee_paise, total_paise")
    .eq("order_id", orderId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!proforma) return null;

  const { data: lines, error: linesError } = await supabase
    .from("proforma_lines")
    .select("id, name, quantity, unit_price_paise, in_stock, substitute_for")
    .eq("proforma_id", proforma.id)
    .order("name");
  if (linesError) throw linesError;

  return {
    id: proforma.id,
    version: proforma.version,
    subtotalPaise: Number(proforma.subtotal_paise),
    gstIncludedPaise: Number(proforma.gst_included_paise),
    deliveryFeePaise: Number(proforma.delivery_fee_paise),
    totalPaise: Number(proforma.total_paise),
    lines: lines.map((line) => ({
      id: line.id,
      name: line.name,
      quantity: line.quantity,
      unitPricePaise: Number(line.unit_price_paise),
      inStock: line.in_stock,
      substituteFor: line.substitute_for,
    })),
  };
}

async function loadEvents(orderId: string): Promise<OrderEventView[]> {
  const { data, error } = await supabase
    .from("order_events")
    .select("to_state, created_at")
    .eq("order_id", orderId)
    .order("created_at");
  if (error) throw error;
  return data.map((e) => ({ toState: e.to_state, createdAt: e.created_at }));
}

export function useOrder(orderId: string) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [proforma, setProforma] = useState<ProformaView | null>(null);
  const [invoice, setInvoice] = useState<InvoiceView | null>(null);
  const [events, setEvents] = useState<OrderEventView[]>([]);
  const [deliveryCode, setDeliveryCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { data, error: orderError } = await supabase
        .from("orders")
        .select("id, status, created_at")
        .eq("id", orderId)
        .maybeSingle();
      if (orderError) throw orderError;
      if (!data) {
        setError("We could not find this order.");
      } else {
        setOrder({ id: data.id, status: data.status, createdAt: data.created_at });
        const [latestProforma, latestInvoice, orderEvents, code] = await Promise.all([
          loadLatestProforma(orderId),
          showsInvoice(data.status) ? loadInvoice(orderId) : Promise.resolve(null),
          loadEvents(orderId),
          showsDeliveryCode(data.status) ? loadDeliveryCode(orderId) : Promise.resolve(null),
        ]);
        setProforma(latestProforma);
        setInvoice(latestInvoice);
        setDeliveryCode(code);
        setEvents(orderEvents);
        setError(null);
      }
    } catch {
      setError("We could not load this order. Pull down to try again.");
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void refresh();
    const channel = supabase
      .channel(`order-${orderId}-${Crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders", filter: `id=eq.${orderId}` },
        () => {
          void refresh();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [orderId, refresh]);

  return { order, proforma, invoice, events, deliveryCode, loading, error, refresh };
}
