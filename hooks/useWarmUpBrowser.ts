import * as WebBrowser from "expo-web-browser";
import { useEffect } from "react";
import { Platform } from "react-native";

/** Preloads the browser, so signing in with Google opens faster. Android only. */
export const useWarmUpBrowser = () => {
  useEffect(() => {
    if (Platform.OS !== "android") return;
    void WebBrowser.warmUpAsync().catch(() => undefined);
    return () => void WebBrowser.coolDownAsync().catch(() => undefined);
  }, []);
};
