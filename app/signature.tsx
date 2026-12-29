import { useLocalSearchParams, useRouter } from "expo-router";
import { CheckCircle, ChevronLeft, CloudOff } from "lucide-react-native";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import SignatureScreen, { type SignatureViewRef } from "react-native-signature-canvas";
import { FilterChip } from "@/components/FilterChip";
import { PhotoProof } from "@/components/PhotoProof";
import Button from "@/components/ui/Button";
import { OutboxNotice } from "@/components/OutboxNotice";
import { useOutbox } from "@/hooks/useOutbox";
import { useShipmentApi } from "@/hooks/useShipmentApi";
import { ApiError, errorMessage } from "@/lib/http";
import type { Outcome } from "@/lib/outbox";

const WEB_STYLE = `
  .m-signature-pad { box-shadow: none; border: none; background-color: #ffffff; }
  .m-signature-pad--body { border: 2px dashed #57514b; border-radius: 16px; }
  .m-signature-pad--footer { display: none; margin: 0; }
  body, html { background-color: #ffffff; height: 100%; }
`;

/** Proof of delivery. The shipment becomes Delivered only when this succeeds. */
export default function ProofScreen() {
  const { shipmentId, trackingNumber } = useLocalSearchParams<{ shipmentId: string; trackingNumber: string }>();
  const router = useRouter();
  const { submitCode } = useShipmentApi();
  const { outbox } = useOutbox();
  const pad = useRef<SignatureViewRef>(null);
  const [method, setMethod] = useState<"signature" | "code" | "photo">("signature");
  const [code, setCode] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [receivedBy, setReceivedBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Outcome | null>(null);

  const submit = async (send: () => Promise<Outcome>) => {
    setBusy(true);
    setError(null);
    try {
      setDone(await send());
    } catch (e) {
      // The signature stays on the pad, so the rider can simply try again
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const sign = (signature: string) => {
    if (outbox) void submit(() => outbox.perform({ id: shipmentId, trackingNumber }, { kind: "signature", signature }));
  };
  const sendPhoto = () => {
    if (outbox && photo) void submit(() => outbox.perform({ id: shipmentId, trackingNumber }, { kind: "photo", photo, receivedBy: receivedBy.trim() }));
  };
  const checkCode = () =>
    submit(async () => {
      try {
        // Earlier scans of this job have to reach the server first
        await outbox?.flush();
        await submitCode(shipmentId, code);
        return "sent";
      } catch (e) {
        if (e instanceof ApiError && e.code === "NETWORK") throw new ApiError("A code can't be checked without a signal. Ask for a signature or take a photo instead: it is saved on this phone.", 0, "NETWORK");
        throw e;
      }
    });

  if (done) {
    return (
      <SafeAreaView className="flex-1 bg-white">
        <View className="flex-1 justify-center p-6">
        <View accessibilityLiveRegion="polite" className="mb-8 items-center">
          {done === "sent" ? <CheckCircle size={72} color="#047857" /> : <CloudOff size={72} color="#92400e" />}
          <Text className="mt-4 text-center font-display text-5xl text-ink">{done === "sent" ? "Delivered" : "Saved on this phone"}</Text>
          <Text className="mt-1 text-lg text-stone-700">{trackingNumber}</Text>
        </View>
        <OutboxNotice shipmentId={shipmentId} />
        <Button title="Back to my jobs" onPress={() => router.dismissTo("/(tabs)")} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-white">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1">
        <View className="flex-row items-center px-2 py-2">
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" disabled={busy} onPress={() => router.back()} className="h-12 w-12 items-center justify-center">
            <ChevronLeft size={28} color="#14110f" />
          </TouchableOpacity>
          <View className="flex-1">
            <Text accessibilityRole="header" className="font-display text-3xl text-ink">Confirm delivery</Text>
            <Text className="text-base text-stone-700">{trackingNumber}</Text>
          </View>
        </View>
        <View accessibilityRole="tablist" className="flex-row gap-2 px-4 pb-3">
          <FilterChip label="Signature" active={method === "signature"} onPress={() => setMethod("signature")} />
          <FilterChip label="Code" active={method === "code"} onPress={() => setMethod("code")} />
          <FilterChip label="Photo" active={method === "photo"} onPress={() => setMethod("photo")} />
        </View>

        {/* Kept mounted, so switching tabs doesn't erase a signature */}
        <View style={{ display: method === "signature" ? "flex" : "none" }} className="flex-1 px-4" pointerEvents={busy ? "none" : "auto"}>
          <Text className="mb-2 text-base text-stone-800">Ask the person receiving the package to sign here.</Text>
          <SignatureScreen
            ref={pad}
            onOK={sign}
            onEmpty={() => setError("Ask the customer to sign first.")}
            webStyle={WEB_STYLE}
            backgroundColor="#ffffff"
            imageType="image/png"
          />
        </View>
        {method === "code" && (
          <View className="flex-1 px-4 pt-4">
            <Text className="mb-3 text-base text-stone-800">Enter the 6-digit code that the sender shared with the customer.</Text>
            <TextInput
              autoFocus
              accessibilityLabel="Delivery code"
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, ""))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              maxLength={6}
              editable={!busy}
              className="h-20 rounded-2xl border-2 border-ink text-center text-4xl font-bold tracking-widest text-ink"
            />
          </View>
        )}

        {method === "photo" && <PhotoProof photo={photo} receivedBy={receivedBy} busy={busy} onPhoto={setPhoto} onReceivedBy={setReceivedBy} />}

        <View className="px-4 pb-4 pt-3">
          {error && <Text accessibilityRole="alert" className="mb-3 text-center text-base font-semibold text-red-800">{error}</Text>}
          <View className="flex-row gap-3">
            {method === "signature" && (
              <View className="flex-1">
                <Button title="Clear" variant="secondary" disabled={busy} onPress={() => pad.current?.clearSignature()} />
              </View>
            )}
            <View className="flex-[2]">
              <Button
                title="Confirm delivery"
                loading={busy}
                disabled={(method === "code" && code.length !== 6) || (method === "photo" && (!photo || !receivedBy.trim()))}
                onPress={() => {
                  if (method === "signature") pad.current?.readSignature();
                  else if (method === "photo") sendPhoto();
                  else void checkCode();
                }}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
