import { useUser } from "@clerk/expo";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, MapPinCheck, Navigation, Phone } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Linking, RefreshControl, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActionBar } from "@/components/ActionBar";
import { JobProgress } from "@/components/JobProgress";
import { OutboxNotice } from "@/components/OutboxNotice";
import { PaymentCard } from "@/components/PaymentCard";
import { ProblemSheet } from "@/components/ProblemSheet";
import { StatusBadge } from "@/components/StatusBadge";
import Button from "@/components/ui/Button";
import { useOutbox } from "@/hooks/useOutbox";
import { useRealtime } from "@/hooks/useRealtime";
import { useShipmentApi } from "@/hooks/useShipmentApi";
import { due, kes, mustCollect } from "@/lib/due";
import { isDone, navigationUrl, nextStep } from "@/lib/flow";
import { formatTime, formatWindow } from "@/lib/format";
import { errorMessage } from "@/lib/http";
import { withOutbox } from "@/lib/outbox";
import { readTaskCache } from "@/lib/taskCache";
import type { Shipment } from "@/types";

const openUrl = (url: string) => Linking.openURL(url).catch(() => Alert.alert("Couldn't open that", "No app on this phone can open it."));

function Stop({ title, name, phone, address, lat, lng, current, note }: { title: string; name: string; phone: string | null; address: string | null; lat: number | null; lng: number | null; current: boolean; note?: string | null }) {
  return (
    <View className={`mb-4 rounded-3xl bg-white p-5 ${current ? "border-2 border-brand" : ""}`}>
      <Text className="text-sm font-bold text-stone-700">{title}</Text>
      <Text className="mt-1 font-display text-3xl text-ink">{address ?? "Address not given"}</Text>
      <Text className="mt-0.5 text-base text-stone-800">{name}</Text>
      {note && <Text className="mt-1 text-base font-bold text-ink">{note}</Text>}
      <View className="mt-3 flex-row gap-3">
        {address && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Navigate to ${address}`} onPress={() => openUrl(navigationUrl(address, lat, lng))} className="h-12 flex-1 flex-row items-center justify-center rounded-xl bg-ink">
            <Navigation size={18} color="white" />
            <Text className="ml-2 text-base font-bold text-white">Navigate</Text>
          </TouchableOpacity>
        )}
        {phone && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Call ${name}`} onPress={() => openUrl(`tel:${phone}`)} className="h-12 flex-1 flex-row items-center justify-center rounded-xl border-2 border-ink">
            <Phone size={18} color="#14110f" />
            <Text className="ml-2 text-base font-bold text-ink">Call</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // This route stays mounted inside the tabs, so each job needs its own state
  return <TaskDetail key={id} id={id} />;
}

function TaskDetail({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useUser();
  const userId = user?.id;
  const { getShipment } = useShipmentApi();
  const { outbox, state } = useOutbox();
  const [loaded, setTask] = useState<Shipment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [problemOpen, setProblemOpen] = useState(false);
  const [problemError, setProblemError] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const fresh = await getShipment(id);
      if (request === latest.current) {
        setTask(fresh);
        setError(null);
      }
      return fresh;
    } catch (e) {
      const cached = userId ? await readTaskCache(userId) : null;
      if (request === latest.current) {
        setTask((t) => t ?? cached?.tasks.find((s) => s.id === id) ?? null);
        setError(errorMessage(e));
      }
      return null;
    }
  }, [getShipment, id, userId]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  useRealtime({ tasks_changed: () => void reload(), connect: () => void reload() });

  // Dispatch may have changed something else while this waited to be sent
  const answer = state.sent[id];
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only sets state once the server has answered
    if (answer) void reload();
  }, [answer, reload]);

  if (!loaded) {
    return (
      <SafeAreaView className="flex-1 bg-ground">
        <View className="flex-1 justify-center p-6">
        {error ? (
          <View className="gap-3">
            <Text accessibilityRole="alert" className="mb-2 text-center text-lg text-ink">{error}</Text>
            <OutboxNotice shipmentId={id} />
            <Button title="Try again" onPress={() => void reload()} />
            <Button title="Back to my jobs" variant="secondary" onPress={() => router.replace("/(tabs)")} />
          </View>
        ) : (
          <View accessibilityLabel="Loading job" className="gap-4">
            {[0, 1, 2].map((i) => <View key={i} className="h-36 rounded-2xl bg-stone-200" />)}
          </View>
        )}
        </View>
      </SafeAreaView>
    );
  }

  const task = withOutbox(loaded, state);
  // A refused update has to be settled first, or the next one would be refused too
  const step = state.entries.some((e) => e.shipmentId === id && e.problem) ? null : nextStep(task);

  const onNext = async () => {
    if (!step || !outbox) return;
    if (step.kind !== "accept") {
      const scan = () => router.push({ pathname: "/scanner", params: { shipmentId: task.id, trackingNumber: task.trackingNumber, status: task.status } });
      const owed = mustCollect(task);
      if (step.kind !== "proof" || owed === null) return scan();
      if (due(task).goods) {
        // The API refuses this too: without the money, the shop would lose its goods
        Alert.alert("Collect the money first", `The customer has to pay ${kes(owed)} for this order by M-Pesa. If they won't pay, don't hand it over: report a problem instead.`);
        return;
      }
      const amount = owed ? kes(owed) : "The payment";
      Alert.alert("Not paid yet", `${amount} hasn't been received by M-Pesa. Collect it before you hand over the package.`, [
        { text: "Collect payment", style: "cancel" },
        { text: "Hand over anyway", style: "destructive", onPress: scan },
      ]);
      return;
    }
    setBusy(true);
    try {
      await outbox.perform(task, { kind: "accept" }); // shown as accepted straight away
    } catch (e) {
      Alert.alert("Job not accepted", errorMessage(e));
      void reload();
    } finally {
      setBusy(false);
    }
  };

  const reportProblem = async (reason: string) => {
    if (!outbox) return;
    setBusy(true);
    setProblemError(null);
    try {
      await outbox.perform(task, { kind: "status", status: "Failed", failureReason: reason });
      setProblemOpen(false);
    } catch (e) {
      setProblemError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const pickup = (
    <Stop key="pickup" title="Pick up from" name={task.senderName ?? task.sender} phone={task.senderPhone} address={task.pickupAddress} lat={task.pickupLat} lng={task.pickupLng} current={task.status === "Pending"} note={formatWindow(task.pickupFrom, task.pickupTo)} />
  );
  const dropOff = (
    <Stop key="drop" title="Deliver to" name={task.receiverName} phone={task.receiverPhone} address={task.destination} lat={task.destLat} lng={task.destLng} current={task.status === "In Transit"} note={[formatWindow(task.deliverFrom, task.deliverTo), task.pinnedByReceiver ? "Exact spot pinned by the customer" : null].filter(Boolean).join(". ") || null} />
  );

  return (
    <SafeAreaView className="flex-1 bg-ground" edges={["top"]}>
      <View className="flex-row items-center bg-white px-2 py-2">
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to my jobs" onPress={() => router.replace("/(tabs)")} className="h-12 w-12 items-center justify-center">
          <ChevronLeft size={28} color="#14110f" />
        </TouchableOpacity>
        <Text accessibilityRole="header" className="flex-1 text-lg font-bold text-ink">{task.trackingNumber}</Text>
        <View className="mr-2"><StatusBadge status={task.status} /></View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void reload().finally(() => setRefreshing(false));
            }}
          />
        }
      >
        <OutboxNotice shipmentId={id} />
        {error && !state.entries.some((e) => e.shipmentId === id) && (
          <Text accessibilityRole="alert" className="mb-4 rounded-2xl border border-amber-400 bg-amber-100 p-4 text-base font-semibold text-amber-950">
            {error} Showing details saved earlier.
          </Text>
        )}
        {task.status === "Failed" && <Text className="mb-4 rounded-2xl border border-red-700 bg-red-50 p-4 text-base font-semibold text-red-950">Failed: {task.failureReason ?? "no reason given"}</Text>}
        {task.status === "Delivered" && (
          <Text className="mb-4 rounded-2xl border border-emerald-700 bg-emerald-50 p-4 text-base font-semibold text-emerald-950">
            Delivered {formatTime(task.deliveredAt)}
            {task.podMethod === "photo" ? `, left with ${task.receivedBy ?? "somebody"}` : task.podMethod ? `, confirmed by ${task.podMethod === "otp" ? "delivery code" : "signature"}` : ""}
          </Text>
        )}
        {task.status === "In Transit" && task.arrivedAt && (
          <View className="mb-4 flex-row items-center rounded-2xl bg-brand-soft p-4">
            <MapPinCheck size={22} color="#b03503" />
            <Text className="ml-3 flex-1 text-base font-semibold text-ink">You&apos;ve arrived. The customer&apos;s tracking page shows it.</Text>
          </View>
        )}

        {task.status !== "Failed" && <JobProgress task={task} />}

        {task.status === "Pending" ? [pickup, dropOff] : [dropOff, pickup]}

        {task.specialInstructions && (
          <View className="mb-4 rounded-2xl border border-amber-400 bg-amber-50 p-4">
            <Text className="text-sm font-bold text-amber-950">Instructions</Text>
            <Text className="mt-1 text-base text-amber-950">{task.specialInstructions}</Text>
          </View>
        )}
        {(isDone(task.status) ? task.paymentStatus === "Paid" : due(task).anything || task.paymentStatus === "Paid") && <PaymentCard task={task} reload={reload} />}
        <Text className="text-center text-base text-stone-700">{[task.packageType, task.weight].filter(Boolean).join(", ") || "Standard package"}</Text>
      </ScrollView>

      {step && <ActionBar step={step} busy={busy} onNext={() => void onNext()} onProblem={() => setProblemOpen(true)} />}
      <ProblemSheet visible={problemOpen} busy={busy} error={problemError} onClose={() => setProblemOpen(false)} onSubmit={(reason) => void reportProblem(reason)} />
    </SafeAreaView>
  );
}
