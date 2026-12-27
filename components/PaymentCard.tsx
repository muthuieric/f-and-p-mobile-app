import { CheckCircle } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, TextInput, View } from "react-native";
import Button from "@/components/ui/Button";
import { useRealtime } from "@/hooks/useRealtime";
import { useShipmentApi } from "@/hooks/useShipmentApi";
import { errorMessage } from "@/lib/http";
import type { Shipment } from "@/types";

const POLL_MS = 5000;
const WAIT_MS = 90_000; // M-Pesa prompts expire after about a minute

/** Asks the customer to pay by M-Pesa. `reload` fetches the shipment again. */
export function PaymentCard({ task, reload }: { task: Shipment; reload: () => Promise<Shipment | null> }) {
  const { requestPayment } = useShipmentApi();
  const [phone, setPhone] = useState(task.receiverPhone ?? "");
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const paid = task.paymentStatus === "Paid";

  useRealtime({
    payment_update: (e) => {
      if (e.checkoutRequestId !== checkoutId) return;
      setCheckoutId(null);
      if (e.status === "failed") setMessage(e.reason ? `Payment failed: ${e.reason}` : "The payment didn't go through.");
      void reload();
    },
  });

  // Checks regularly too, in case the live event is missed
  useEffect(() => {
    if (!checkoutId) return;
    const poll = setInterval(() => {
      void reload().then((s) => {
        if (s && s.paymentStatus !== "Pending") setCheckoutId(null);
        if (s?.paymentStatus === "Failed") setMessage("The payment didn't go through.");
      });
    }, POLL_MS);
    const giveUp = setTimeout(() => {
      setCheckoutId(null);
      setMessage("No answer from M-Pesa yet. Ask the customer to check for an SMS before you try again.");
    }, WAIT_MS);
    return () => {
      clearInterval(poll);
      clearTimeout(giveUp);
    };
  }, [checkoutId, reload]);

  const send = async () => {
    setSending(true);
    setMessage(null);
    try {
      setCheckoutId((await requestPayment(task.id, phone)).checkoutRequestId);
    } catch (error) {
      setMessage(errorMessage(error));
      void reload(); // it may have been paid already
    } finally {
      setSending(false);
    }
  };

  if (paid) {
    return (
      <View className="mb-4 flex-row items-center rounded-2xl border border-emerald-700 bg-emerald-50 p-4">
        <CheckCircle size={24} color="#065f46" />
        <View className="ml-3 flex-1">
          <Text className="text-lg font-bold text-emerald-950">Paid</Text>
          {task.mpesaReceipt && <Text className="text-base text-emerald-900">Receipt {task.mpesaReceipt}</Text>}
        </View>
      </View>
    );
  }
  return (
    <View className="mb-4 rounded-2xl border border-slate-300 bg-white p-4">
      <Text className="text-lg font-bold text-slate-950">{task.amountDue != null ? `Collect KES ${Number(task.amountDue).toLocaleString()}` : "Collect payment"}</Text>
      {checkoutId ? (
        <View accessibilityLiveRegion="polite" className="mt-3 flex-row items-center">
          <ActivityIndicator color="#1d4ed8" />
          <Text className="ml-3 flex-1 text-base text-slate-900">Waiting for the customer to enter their M-Pesa PIN…</Text>
        </View>
      ) : (
        <>
          <Text className="mb-1 mt-2 text-sm font-semibold text-slate-800">Customer&apos;s M-Pesa number</Text>
          <TextInput accessibilityLabel="Customer's M-Pesa number" value={phone} onChangeText={setPhone} placeholder="0712 345 678" placeholderTextColor="#475569" keyboardType="phone-pad" maxLength={20} className="mb-3 h-12 rounded-xl border border-slate-400 px-4 text-base text-slate-950" />
          <Button title="Send M-Pesa prompt" variant="outline" loading={sending} disabled={!phone.trim()} onPress={() => void send()} />
        </>
      )}
      {message && <Text accessibilityRole="alert" className="mt-3 text-base font-semibold text-red-800">{message}</Text>}
    </View>
  );
}
