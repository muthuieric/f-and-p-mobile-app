import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/http";
import { readTaskCache, writeTaskCache } from "@/lib/taskCache";
import type { Shipment } from "@/types";
import { useShipmentApi } from "./useShipmentApi";

export type Scope = "active" | "done";
interface State {
  key: string;
  tasks: Shipment[] | null;
  total: number;
  cursor: string | null;
  error: string | null;
  /** Set when showing saved jobs because the server can't be reached */
  savedAt: string | null;
}

/** One paginated list of jobs. Falls back to the jobs saved on the phone when offline. */
export function useTasks(userId: string | null, scope: Scope, q: string) {
  const { getTasks } = useShipmentApi();
  const key = `${scope}:${q}`;
  const [state, setState] = useState<State>({ key, tasks: null, total: 0, cursor: null, error: null, savedAt: null });
  const [busy, setBusy] = useState<"refresh" | "more" | null>(null);
  // Only the newest request may update the list
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const id = ++latest.current;
    try {
      const page = await getTasks(scope, q);
      if (id !== latest.current) return;
      setState({ key, tasks: page.data, total: page.pageInfo.total, cursor: page.pageInfo.nextCursor, error: null, savedAt: null });
      if (scope === "active" && !q) void writeTaskCache(userId, page.data);
    } catch (error) {
      const cached = scope === "active" && !q ? await readTaskCache(userId) : null;
      if (id !== latest.current) return;
      setState((s) => {
        const shown = s.key === key ? s.tasks : null;
        return { ...s, key, cursor: null, tasks: shown ?? cached?.tasks ?? null, total: shown ? s.total : cached?.tasks.length ?? 0, savedAt: cached?.savedAt ?? s.savedAt, error: errorMessage(error) };
      });
    }
  }, [getTasks, userId, scope, q, key]);

  useEffect(() => {
    void refresh();
    // Without a signal the request takes a while to give up, so show the saved jobs meanwhile
    if (!userId || scope !== "active" || q) return;
    void readTaskCache(userId).then((cached) => {
      if (cached) setState((s) => (s.key === key && s.tasks ? s : { key, tasks: cached.tasks, total: cached.tasks.length, cursor: null, error: null, savedAt: cached.savedAt }));
    });
  }, [refresh, userId, scope, q, key]);

  const current = state.key === key;
  return {
    tasks: current ? state.tasks : null,
    total: current ? state.total : 0,
    error: current ? state.error : null,
    savedAt: current ? state.savedAt : null,
    refreshing: busy === "refresh",
    loadingMore: busy === "more",
    refresh,
    pullToRefresh: async () => {
      setBusy("refresh");
      await refresh();
      setBusy(null);
    },
    loadMore: async () => {
      if (!current || !state.cursor || busy) return;
      const id = latest.current;
      setBusy("more");
      try {
        const page = await getTasks(scope, q, state.cursor);
        if (id !== latest.current) return;
        setState((s) => {
          const seen = new Set(s.tasks?.map((t) => t.id));
          return { ...s, tasks: [...(s.tasks ?? []), ...page.data.filter((t) => !seen.has(t.id))], cursor: page.pageInfo.nextCursor };
        });
      } catch {
        // Scrolling to the end again retries
      } finally {
        setBusy(null);
      }
    },
  };
}
