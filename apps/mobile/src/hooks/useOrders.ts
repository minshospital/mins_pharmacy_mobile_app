import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export type OrderSummary = { id: string; status: string; createdAt: string };

export function useOrders() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("orders")
      .select("id, status, created_at")
      .order("created_at", { ascending: false });
    if (err) {
      setError("We could not load your orders. Pull down to try again.");
    } else {
      setError(null);
      setOrders(data.map((o) => ({ id: o.id, status: o.status, createdAt: o.created_at })));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    const channel = supabase
      .channel("my-orders")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        void refresh();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  return { orders, loading, error, refresh };
}
