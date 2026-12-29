import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Entry, OutboxStorage } from "./outbox";

/**
 * One record per action: a signature is large, and Android can't read back a
 * single record of more than about 2 MB. Kept at sign-out, for the same rider.
 */
export function outboxStorage(userId: string): OutboxStorage {
  const prefix = `outbox:${userId}:`;
  return {
    load: async () => {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
      const entries: Entry[] = [];
      for (const key of keys) {
        try {
          const entry = JSON.parse((await AsyncStorage.getItem(key)) ?? "null") as Entry | null;
          if (entry) entries.push(entry);
        } catch {
          // One damaged record must not hide the others
        }
      }
      return entries.sort((a, b) => a.order - b.order);
    },
    put: (entry) => AsyncStorage.setItem(prefix + entry.id, JSON.stringify(entry)),
    remove: (id) => AsyncStorage.removeItem(prefix + id),
  };
}
