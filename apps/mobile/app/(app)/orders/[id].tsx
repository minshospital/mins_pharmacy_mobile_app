import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { formatRupees } from "@minshospital/shared/money";
import { formatIst } from "@minshospital/shared/display";
import { useInvoiceActions } from "../../../src/hooks/useInvoiceActions";
import { useOrder, type InvoiceView, type ProformaView } from "../../../src/hooks/useOrder";
import { useProformaActions } from "../../../src/hooks/useProformaActions";
import type { ReviewDecision } from "../../../src/lib/proforma-review";

const GREEN = "#0a7d4f";
const RED = "#b00020";

function ProformaSummary({ proforma }: { proforma: ProformaView }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontWeight: "600", fontSize: 16 }}>Proforma (quote)</Text>
      {proforma.lines.map((line) => (
        <View key={line.id} style={{ paddingVertical: 4, opacity: line.inStock ? 1 : 0.6 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <Text style={{ flex: 1 }}>
              {line.name} × {line.quantity}
            </Text>
            <Text>
              {line.inStock ? formatRupees(line.unitPricePaise * line.quantity) : "Not charged"}
            </Text>
          </View>
          {line.substituteFor ? (
            <Text style={{ color: "#555" }}>Substitute for {line.substituteFor}</Text>
          ) : null}
          {line.inStock ? null : <Text style={{ color: RED }}>Out of stock</Text>}
        </View>
      ))}
      <Row label="Medicines" value={formatRupees(proforma.subtotalPaise)} />
      <Row label="Includes GST" value={formatRupees(proforma.gstIncludedPaise)} />
      <Row label="Delivery" value={formatRupees(proforma.deliveryFeePaise)} />
      <Row label="Total" value={formatRupees(proforma.totalPaise)} bold />
      <Text style={{ color: "#555" }}>
        Prices are confirmed on the final tax invoice from the pharmacy.
      </Text>
    </View>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  const weight = bold ? "700" : "400";
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Text style={{ fontWeight: weight }}>{label}</Text>
      <Text style={{ fontWeight: weight }}>{value}</Text>
    </View>
  );
}

function ReviewControls({ orderId, onDone }: { orderId: string; onDone: () => Promise<void> }) {
  const { approve, decline, busy, error } = useProformaActions(orderId, onDone);
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [text, setText] = useState("");

  async function submitDecline() {
    if (decision && (await decline(decision, text))) {
      setDecision(null);
      setText("");
    }
  }

  return (
    <View style={{ gap: 10 }}>
      {error ? <Text style={{ color: RED }}>{error}</Text> : null}
      {decision ? (
        <>
          <TextInput
            value={text}
            onChangeText={setText}
            editable={!busy}
            multiline
            maxLength={500}
            placeholder={
              decision === "changes"
                ? "What should the pharmacist change?"
                : "Why are you rejecting this quote?"
            }
            style={{ borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 10 }}
          />
          <Button
            label={decision === "changes" ? "Send change request" : "Reject quote"}
            color={decision === "changes" ? GREEN : RED}
            busy={busy}
            onPress={() => void submitDecline()}
          />
          <Pressable onPress={() => setDecision(null)} disabled={busy}>
            <Text style={{ textAlign: "center" }}>Back</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Button
            label={busy ? "Checking stock..." : "Approve quote"}
            color={GREEN}
            busy={busy}
            onPress={() => void approve()}
          />
          <Pressable onPress={() => setDecision("changes")} disabled={busy}>
            <Text style={{ textAlign: "center", color: GREEN }}>Request changes</Text>
          </Pressable>
          <Pressable onPress={() => setDecision("reject")} disabled={busy}>
            <Text style={{ textAlign: "center", color: RED }}>Reject</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

function InvoiceSection(props: {
  orderId: string;
  status: string;
  invoice: InvoiceView;
  onDone: () => Promise<void>;
}) {
  const { invoice } = props;
  const { confirmCod, openPdf, busy, error } = useInvoiceActions(props.orderId, props.onDone);
  const gstPaise = invoice.cgstPaise + invoice.sgstPaise + invoice.igstPaise;
  const pdfPath = invoice.pdfPath;

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontWeight: "600", fontSize: 16 }}>Tax invoice</Text>
      <Row label="Invoice no." value={invoice.invoiceNumber} />
      <Row label="Date" value={formatIst(invoice.invoiceDate)} />
      {invoice.igstPaise > 0 ? (
        <Row label="IGST" value={formatRupees(invoice.igstPaise)} />
      ) : (
        <>
          <Row label="CGST" value={formatRupees(invoice.cgstPaise)} />
          <Row label="SGST" value={formatRupees(invoice.sgstPaise)} />
        </>
      )}
      <Row label="Includes GST" value={formatRupees(gstPaise)} />
      <Row label="Invoice total" value={formatRupees(invoice.totalPaise)} bold />
      {error ? <Text style={{ color: RED }}>{error}</Text> : null}
      {pdfPath ? (
        <Pressable onPress={() => void openPdf(pdfPath)} disabled={busy}>
          <Text style={{ textAlign: "center", color: GREEN }}>Download invoice (PDF)</Text>
        </Pressable>
      ) : null}
      {props.status === "payment_pending" ? (
        <Button
          label={busy ? "Confirming..." : "Pay cash on delivery"}
          color={GREEN}
          busy={busy}
          onPress={() => void confirmCod()}
        />
      ) : null}
      {props.status === "cod_confirmed" ? (
        <Text>Cash on delivery confirmed. Keep the amount ready for the rider.</Text>
      ) : null}
    </View>
  );
}

function Button(props: { label: string; color: string; busy: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.busy}
      style={{
        backgroundColor: props.color,
        padding: 14,
        borderRadius: 8,
        opacity: props.busy ? 0.6 : 1,
      }}
    >
      <Text style={{ color: "white", textAlign: "center", fontWeight: "600" }}>{props.label}</Text>
    </Pressable>
  );
}

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { order, proforma, invoice, loading, error, refresh } = useOrder(id);

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 16 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refresh()} />}
    >
      {error ? <Text style={{ color: RED }}>{error}</Text> : null}
      {order ? (
        <View style={{ gap: 4 }}>
          <Text style={{ fontWeight: "600", fontSize: 18 }}>{order.status.replace(/_/g, " ")}</Text>
          <Text>Placed {formatIst(order.createdAt)}</Text>
        </View>
      ) : null}
      {proforma ? <ProformaSummary proforma={proforma} /> : null}
      {order?.status === "proforma_sent" && proforma ? (
        <ReviewControls orderId={order.id} onDone={refresh} />
      ) : null}
      {order && invoice ? (
        <InvoiceSection
          orderId={order.id}
          status={order.status}
          invoice={invoice}
          onDone={refresh}
        />
      ) : null}
    </ScrollView>
  );
}
