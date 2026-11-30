import { requireStaff } from "@/lib/auth";
import { paiseToRupeeInput } from "@/lib/delivery-settings";
import { logServerError } from "@/lib/log";
import { DataError } from "@/lib/orders";
import { getDeliverySettings } from "@/lib/settings";
import { SettingsForm } from "./SettingsForm";

export const dynamic = "force-dynamic";

export default async function DeliverySettingsPage() {
  const { supabase } = await requireStaff(["admin"]);
  const settings = await getDeliverySettings(supabase).catch((error: unknown) => {
    logServerError("admin.getSettings", error instanceof DataError ? error.code : "unknown");
    return null;
  });

  if (!settings) {
    return (
      <div className="card empty">We couldn’t load the settings right now. Please refresh.</div>
    );
  }

  return (
    <section className="card admin-narrow">
      <header className="card-head">
        <h2>Delivery area and charges</h2>
      </header>
      <SettingsForm
        pincodes={settings.pincodes.join(", ")}
        deliveryFee={paiseToRupeeInput(settings.deliveryFeePaise)}
        minOrder={paiseToRupeeInput(settings.minOrderPaise)}
      />
    </section>
  );
}
