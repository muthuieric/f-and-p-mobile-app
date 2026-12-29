import { useUser } from "@clerk/clerk-expo";
import { useFocusEffect } from "expo-router";
import { Package, Search } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StatusBar, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FilterChip } from "@/components/FilterChip";
import { OutboxNotice } from "@/components/OutboxNotice";
import { TaskItem } from "@/components/TaskItem";
import Button from "@/components/ui/Button";
import { useOutbox } from "@/hooks/useOutbox";
import { useRealtime } from "@/hooks/useRealtime";
import { useTasks, type Scope } from "@/hooks/useTasks";
import { formatTime } from "@/lib/format";
import { withOutbox } from "@/lib/outbox";

const Skeleton = () => (
  <View accessibilityLabel="Loading jobs" className="flex-1 bg-ground p-4">
    {[0, 1, 2, 3].map((i) => (
      <View key={i} className="mb-3 h-32 rounded-2xl bg-stone-200" />
    ))}
  </View>
);

export default function Dashboard() {
  const { user } = useUser();
  const [scope, setScope] = useState<Scope>("active");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const list = useTasks(user?.id ?? null, scope, q);
  const { refresh } = list;
  const { outbox, state } = useOutbox();

  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);

  useRealtime({ tasks_changed: () => void refresh(), connect: () => void refresh() });

  // Saved work has just reached the server
  useEffect(() => {
    if (Object.keys(state.sent).length) void refresh();
  }, [state.sent, refresh]);

  // Refresh when coming back from a job; useTasks makes the first request itself
  const focusedBefore = useRef(false);
  const latestRefresh = useRef(refresh);
  useEffect(() => {
    latestRefresh.current = refresh;
  }, [refresh]);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) void latestRefresh.current();
      focusedBefore.current = true;
    }, []),
  );

  const summary = !list.tasks ? "Loading…" : `${list.total} ${scope === "active" ? "to do" : "finished"}`;
  return (
    <SafeAreaView className="flex-1 bg-ink" edges={["top"]}>
      <StatusBar barStyle="light-content" />
      <View className="bg-ink px-4 pb-4 pt-4">
        <View className="mb-3 flex-row items-end justify-between">
          <Text accessibilityRole="header" className="font-display text-5xl text-white">My jobs</Text>
          <Text className="mb-1 text-base font-semibold text-stone-300">{list.tasks || !list.error ? summary : ""}</Text>
        </View>
        <View accessibilityRole="tablist" className="mb-3 flex-row gap-2">
          <FilterChip label="To do" active={scope === "active"} onPress={() => setScope("active")} />
          <FilterChip label="Finished" active={scope === "done"} onPress={() => setScope("done")} />
        </View>
        <View className="h-12 flex-row items-center rounded-xl bg-white px-3">
          <Search size={20} color="#57514b" />
          <TextInput
            accessibilityLabel="Search jobs"
            placeholder="Tracking number, name or address"
            placeholderTextColor="#57514b"
            autoCorrect={false}
            clearButtonMode="while-editing"
            maxLength={100}
            className="ml-2 h-full flex-1 text-base text-ink"
            value={text}
            onChangeText={setText}
          />
        </View>
      </View>

      {list.error && list.tasks && (
        <View accessibilityLiveRegion="polite" className="border-b border-amber-400 bg-amber-100 px-4 py-3">
          <Text className="text-sm font-semibold text-amber-950">
            {list.savedAt ? `Showing jobs saved at ${formatTime(list.savedAt)}. ` : ""}
            {list.error}
          </Text>
        </View>
      )}

      {!list.tasks && !list.error ? (
        <Skeleton />
      ) : !list.tasks ? (
        <View className="flex-1 justify-center bg-ground px-6">
          <OutboxNotice />
          <Text className="mb-4 text-center text-base text-ink">{list.error}</Text>
          <Button title="Try again" onPress={() => void list.refresh()} />
        </View>
      ) : (
        <FlatList
          data={list.tasks}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <TaskItem item={withOutbox(item, state)} unsent={state.entries.some((e) => e.shipmentId === item.id)} />}
          extraData={state}
          ListHeaderComponent={<OutboxNotice />}
          className="bg-ground"
          contentContainerStyle={{ padding: 16, flexGrow: 1 }}
          onRefresh={() => {
            void outbox?.flush();
            void list.pullToRefresh();
          }}
          refreshing={list.refreshing}
          onEndReached={() => void list.loadMore()}
          onEndReachedThreshold={0.4}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={list.loadingMore ? <ActivityIndicator color="#b03503" /> : null}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center p-8">
              <Package size={48} color="#57514b" />
              <Text className="mt-3 text-center text-lg font-bold text-ink">{q ? "No matching jobs" : scope === "active" ? "No jobs right now" : "No finished jobs yet"}</Text>
              <Text className="mt-1 text-center text-base text-stone-700">{q ? "Check the spelling, or look in the other tab." : scope === "active" ? "New jobs appear here as soon as dispatch assigns them." : "Jobs move here once they are delivered or failed."}</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
