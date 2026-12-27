import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Text, TextInput, TouchableOpacity, View } from "react-native";
import Button from "@/components/ui/Button";

const REASONS = ["Customer unavailable", "Wrong address", "Gate locked", "Customer refused", "Package damaged"];

export function ProblemSheet({ visible, busy, error, onClose, onSubmit }: { visible: boolean; busy: boolean; error: string | null; onClose: () => void; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const chosen = reason === "Other" ? other.trim() : reason;
  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1 justify-end bg-black/60">
        <View accessibilityViewIsModal className="rounded-t-3xl bg-white p-5 pb-8">
          <Text accessibilityRole="header" className="text-xl font-bold text-slate-950">What went wrong?</Text>
          <Text className="mb-4 mt-1 text-base text-slate-700">This ends the job as failed. Only dispatch can reopen it.</Text>
          <View accessibilityRole="radiogroup" className="gap-2">
            {[...REASONS, "Other"].map((r) => (
              <TouchableOpacity
                key={r}
                accessibilityRole="radio"
                accessibilityState={{ checked: reason === r }}
                onPress={() => setReason(r)}
                className={`h-12 justify-center rounded-xl border-2 px-4 ${reason === r ? "border-red-700 bg-red-50" : "border-slate-300 bg-white"}`}
              >
                <Text className="text-base font-semibold text-slate-900">{r}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {reason === "Other" && (
            <TextInput autoFocus accessibilityLabel="Describe the problem" placeholder="Describe the problem" placeholderTextColor="#475569" maxLength={300} value={other} onChangeText={setOther} className="mt-3 h-12 rounded-xl border border-slate-400 px-4 text-base text-slate-950" />
          )}
          {error && <Text accessibilityRole="alert" className="mt-3 text-base font-semibold text-red-800">{error}</Text>}
          <View className="mt-5 flex-row gap-3">
            <View className="flex-1"><Button title="Cancel" variant="secondary" disabled={busy} onPress={onClose} /></View>
            <View className="flex-1"><Button title="Fail this job" variant="danger" loading={busy} disabled={!chosen} onPress={() => onSubmit(chosen)} /></View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
