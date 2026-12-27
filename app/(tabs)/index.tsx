import { useUser } from "@clerk/clerk-expo";
import { useFocusEffect } from "expo-router";
import { Package, Search } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StatusBar, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FilterChip } from "@/components/FilterChip";
import { TaskItem } from "@/components/TaskItem";
import Button from "@/components/ui/Button";
import { useRealtime } from "@/hooks/useRealtime";
import { useTasks, type Scope } from "@/hooks/useTasks";
import { formatTime } from "@/lib/format";

const Skeleton = () => (
  <View accessibilityLabel="Loading jobs" className="p-4">
    {[0, 1, 2, 3].map((i) => (
      <View key={i} className="mb-3 h-32 rounded-2xl bg-slate-200" />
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

  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);

  useRealtime({ tasks_changed: () => void refresh(), connect: () => void refresh() });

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
    <SafeAreaView className="flex-1 bg-slate-100" edges={["top"]}>
      <StatusBar barStyle="dark-content" />
      <View className="border-b border-slate-300 bg-white px-4 pb-4 pt-3">
        <View className="mb-3 flex-row items-end justify-between">
          <Text accessibilityRole="header" className="text-2xl font-bold text-slate-950">My jobs</Text>
          <Text className="text-base text-slate-700">{list.tasks || !list.error ? summary : ""}</Text>
        </View>
        <View accessibilityRole="tablist" className="mb-3 flex-row gap-2">
          <FilterChip label="To do" active={scope === "active"} onPress={() => setScope("active")} />
          <FilterChip label="Finished" active={scope === "done"} onPress={() => setScope("done")} />
        </View>
        <View className="h-12 flex-row items-center rounded-xl border border-slate-400 bg-white px-3">
          <Search size={20} color="#475569" />
          <TextInput
            accessibilityLabel="Search jobs"
            placeholder="Tracking number, name or address"
            placeholderTextColor="#475569"
            autoCorrect={false}
            clearButtonMode="while-editing"
            maxLength={100}
            className="ml-2 h-full flex-1 text-base text-slate-950"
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
        <View className="flex-1 justify-center px-6">
          <Text className="mb-4 text-center text-base text-slate-900">{list.error}</Text>
          <Button title="Try again" onPress={() => void list.refresh()} />
        </View>
      ) : (
        <FlatList
          data={list.tasks}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <TaskItem item={item} />}
          contentContainerStyle={{ padding: 16, flexGrow: 1 }}
          onRefresh={() => void list.pullToRefresh()}
          refreshing={list.refreshing}
          onEndReached={() => void list.loadMore()}
          onEndReachedThreshold={0.4}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={list.loadingMore ? <ActivityIndicator color="#1d4ed8" /> : null}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center p-8">
              <Package size={48} color="#475569" />
              <Text className="mt-3 text-center text-lg font-bold text-slate-900">{q ? "No matching jobs" : scope === "active" ? "No jobs right now" : "No finished jobs yet"}</Text>
              <Text className="mt-1 text-center text-base text-slate-700">{q ? "Check the spelling, or look in the other tab." : scope === "active" ? "New jobs appear here as soon as dispatch assigns them." : "Jobs move here once they are delivered or failed."}</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
