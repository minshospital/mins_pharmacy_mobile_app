import { useState, type ComponentProps } from "react";
import { Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { formatRupees } from "@minshospital/shared/money";
import { formatIst } from "@minshospital/shared/display";
import { useInvoiceActions } from "../../../src/hooks/useInvoiceActions";
import { useOrder, type InvoiceView, type ProformaView } from "../../../src/hooks/useOrder";
import { useProformaActions } from "../../../src/hooks/useProformaActions";
import { buildTimeline, presentStatus, type StatusTone } from "../../../src/lib/order-status";
import type { ReviewDecision } from "../../../src/lib/proforma-review";
import { Button } from "../../../src/ui/Button";
import { Card } from "../../../src/ui/Card";
import { ErrorText } from "../../../src/ui/ErrorText";
import { Header } from "../../../src/ui/Header";
import { Screen } from "../../../src/ui/Screen";
import { LoadingState } from "../../../src/ui/States";
import { Timeline } from "../../../src/ui/Timeline";
import { colors, radius, toneColors } from "../../../src/ui/theme";

const QUOTE_STEP = 1;
const INVOICE_STEP = 2;

const TONE_ICON: Record<StatusTone, ComponentProps<typeof Ionicons>["name"]> = {
  success: "checkmark-circle-outline",
  info: "time-outline",
  warning: "alert-circle-outline",
  danger: "close-circle-outline",
};

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { order, proforma, invoice, events, deliveryCode, loading, error, refresh } = useOrder(id);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const header = <Header title="Order Details" back />;

  if (!order) {
    return (
      <Screen header={header} scroll={false}>
        {loading ? <LoadingState message="Loading your order…" /> : <ErrorText message={error} />}
      </Screen>
    );
  }

  const status = presentStatus(order.status);
  const awaitingReview = order.status === "proforma_sent";
  const steps = buildTimeline(order.status, order.createdAt, events);

  function renderExtra(index: number) {
    if (!order) return null;
    if (index === QUOTE_STEP && proforma) {
      const open = quoteOpen || awaitingReview;
      return (
        <Card>
          <Text style={styles.caption}>Total Amount</Text>
          <Text style={styles.amount}>{formatRupees(proforma.totalPaise)}</Text>
          {awaitingReview ? null : (
            <Button
              compact
              label={open ? "Hide Quote" : "View Quote"}
              onPress={() => setQuoteOpen((v) => !v)}
            />
          )}
          {open ? <ProformaSummary proforma={proforma} /> : null}
          {awaitingReview ? <ReviewControls orderId={order.id} onDone={refresh} /> : null}
        </Card>
      );
    }
    if (index === INVOICE_STEP && invoice) {
      return (
        <InvoiceSection
          orderId={order.id}
          status={order.status}
          invoice={invoice}
          onDone={refresh}
        />
      );
    }
    return null;
  }

  return (
    <Screen
      header={header}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refresh()} />}
    >
      <View style={[styles.hero, { backgroundColor: toneColors[status.tone].bg }]}>
        <Ionicons name={TONE_ICON[status.tone]} size={48} color={toneColors[status.tone].fg} />
        <View style={styles.heroText}>
          <Text style={styles.heroTitle}>{status.title}</Text>
          <Text style={styles.heroMessage}>{status.message}</Text>
        </View>
      </View>
      <ErrorText message={error} />
      {deliveryCode ? <DeliveryCodeCard code={deliveryCode} /> : null}
      <Timeline steps={steps} renderExtra={renderExtra} />
    </Screen>
  );
}

function DeliveryCodeCard({ code }: { code: string }) {
  return (
    <Card>
      <Text style={styles.cardTitle}>Delivery Code</Text>
      <Text
        style={styles.deliveryCode}
        accessibilityLabel={`Delivery code ${code.split("").join(" ")}`}
      >
        {code}
      </Text>
      <Text style={styles.note}>
        Share this code with the rider only when you receive your medicines.
      </Text>
    </Card>
  );
}

function ProformaSummary({ proforma }: { proforma: ProformaView }) {
  return (
    <View style={styles.block}>
      <View style={styles.divider} />
      {proforma.lines.map((line) => (
        <View key={line.id} style={[styles.line, !line.inStock && styles.unavailable]}>
          <View style={styles.rowBetween}>
            <Text style={styles.lineName}>
              {line.name} × {line.quantity}
            </Text>
            <Text style={styles.lineAmount}>
              {line.inStock ? formatRupees(line.unitPricePaise * line.quantity) : "Not charged"}
            </Text>
          </View>
          {line.substituteFor ? (
            <Text style={styles.note}>Substitute for {line.substituteFor}</Text>
          ) : null}
          {line.inStock ? null : <Text style={styles.outOfStock}>Out of stock</Text>}
        </View>
      ))}
      <View style={styles.divider} />
      <Row label="Medicines" value={formatRupees(proforma.subtotalPaise)} />
      <Row label="Includes GST" value={formatRupees(proforma.gstIncludedPaise)} />
      <Row label="Delivery" value={formatRupees(proforma.deliveryFeePaise)} />
      <Row label="Total" value={formatRupees(proforma.totalPaise)} bold />
      <Text style={styles.note}>
        Prices are confirmed on the final tax invoice from the pharmacy.
      </Text>
    </View>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={styles.rowBetween}>
      <Text style={[styles.rowText, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.rowText, bold && styles.bold]}>{value}</Text>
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

  if (decision) {
    const changes = decision === "changes";
    return (
      <View style={styles.block}>
        <TextInput
          value={text}
          onChangeText={setText}
          editable={!busy}
          multiline
          maxLength={500}
          placeholder={
            changes ? "What should the pharmacist change?" : "Why are you rejecting this quote?"
          }
          placeholderTextColor={colors.faint}
          style={styles.textArea}
        />
        <ErrorText message={error} />
        <Button
          label={changes ? "Send change request" : "Reject quote"}
          variant={changes ? "filled" : "danger"}
          busy={busy}
          onPress={() => void submitDecline()}
        />
        <TextLink label="Back" onPress={() => setDecision(null)} disabled={busy} />
      </View>
    );
  }

  return (
    <View style={styles.block}>
      <ErrorText message={error} />
      <Button
        label={busy ? "Checking stock…" : "Approve Quote"}
        busy={busy}
        onPress={() => void approve()}
      />
      <TextLink label="Request changes" onPress={() => setDecision("changes")} disabled={busy} />
      <TextLink label="Reject" danger onPress={() => setDecision("reject")} disabled={busy} />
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
    <Card>
      <Text style={styles.cardTitle}>Tax Invoice</Text>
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
      <ErrorText message={error} />
      {pdfPath ? (
        <Button
          compact
          variant="outline"
          icon="download-outline"
          label="Download Invoice (PDF)"
          disabled={busy}
          onPress={() => void openPdf(pdfPath)}
        />
      ) : null}
      {props.status === "payment_pending" ? (
        <Button
          label={busy ? "Confirming…" : "Pay Cash on Delivery"}
          icon="cash-outline"
          busy={busy}
          onPress={() => void confirmCod()}
        />
      ) : null}
      {props.status === "cod_confirmed" ? (
        <Text style={styles.note}>
          Cash on delivery confirmed. Keep the amount ready for the rider.
        </Text>
      ) : null}
    </Card>
  );
}

function TextLink(props: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      disabled={props.disabled}
      style={styles.textLink}
    >
      <Text style={[styles.textLinkLabel, props.danger && styles.dangerText]}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    padding: 20,
    borderRadius: radius.lg,
  },
  heroText: { flex: 1, gap: 4 },
  heroTitle: { fontSize: 22, fontWeight: "700", color: colors.text },
  heroMessage: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  caption: { fontSize: 14, color: colors.muted },
  amount: { fontSize: 22, fontWeight: "700", color: colors.text },
  cardTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
  deliveryCode: {
    fontSize: 40,
    fontWeight: "700",
    letterSpacing: 12,
    textAlign: "center",
    color: colors.primary,
  },
  block: { gap: 10 },
  divider: { height: 1, backgroundColor: colors.border },
  line: { gap: 2 },
  unavailable: { opacity: 0.6 },
  lineName: { flex: 1, fontSize: 15, color: colors.text },
  lineAmount: { fontSize: 15, color: colors.text },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  rowText: { fontSize: 15, color: colors.text },
  bold: { fontWeight: "700" },
  note: { fontSize: 13, color: colors.muted },
  outOfStock: { fontSize: 13, color: colors.danger },
  textArea: {
    minHeight: 90,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
    fontSize: 16,
    color: colors.text,
    textAlignVertical: "top",
  },
  textLink: { minHeight: 44, justifyContent: "center" },
  textLinkLabel: { textAlign: "center", fontSize: 16, fontWeight: "600", color: colors.primary },
  dangerText: { color: colors.danger },
});
