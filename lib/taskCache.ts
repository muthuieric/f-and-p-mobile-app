import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Shipment } from "@/types";

const KEY = "tasks:active";

export interface CachedTasks {
  userId: string;
  savedAt: string;
  tasks: Shipment[];
}

/** The last active jobs, so riders can still see addresses without a signal. */
export async function readTaskCache(userId: string): Promise<CachedTasks | null> {
  try {
    const cached = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null") as CachedTasks | null;
    return cached?.userId === userId ? cached : null;
  } catch {
    return null;
  }
}

export const writeTaskCache = (userId: string, tasks: Shipment[]) =>
  AsyncStorage.setItem(KEY, JSON.stringify({ userId, tasks, savedAt: new Date().toISOString() } satisfies CachedTasks)).catch(() => undefined);

/** Holds customer names and phone numbers, so it must be cleared at sign-out. */
export const clearTaskCache = () => AsyncStorage.removeItem(KEY).catch(() => undefined);
