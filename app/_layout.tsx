import { ClerkLoaded, ClerkProvider, useAuth, useUser } from "@clerk/expo";
import { useFonts } from "expo-font";
import { SplashScreen, Stack, useRouter, useSegments, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, Alert, Linking, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import "../global.css";
import Button from "@/components/ui/Button";
import { resourceCache } from "@clerk/expo/resource-cache";
import { useJobAlerts } from "@/hooks/useJobAlerts";
import { useLocationReporting } from "@/hooks/useLocationReporting";
import { OutboxProvider } from "@/hooks/useOutbox";
import { reportError, startErrorAlerts } from "@/lib/errorAlerts";
import { clearTaskCache } from "@/lib/taskCache";
import { tokenCache } from "@/utils/cache";

// The splash stays up until the headline font is ready, so text doesn't jump
void SplashScreen.preventAutoHideAsync();
startErrorAlerts();

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey) {
  throw new Error("Missing Publishable Key. Please set EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY in your .env");
}

/** Shown by Expo Router if a screen crashes, instead of closing the app. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => reportError(error), [error]);
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12 }}>
        <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: "700", textAlign: "center" }}>Something went wrong</Text>
        <Text style={{ fontSize: 16, textAlign: "center", marginBottom: 12 }}>Your jobs are safe. Try again, or close and reopen the app.</Text>
        <Button title="Try again" onPress={() => void retry()} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function InitialLayout() {
  const { isLoaded: isAuthLoaded, isSignedIn, signOut } = useAuth();
  const { user, isLoaded: isUserLoaded } = useUser();
  const group = useSegments()[0];
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const loaded = isAuthLoaded && isUserLoaded;
  const isDriver = user?.publicMetadata?.role === "driver";
  // Runs here, not on one screen, so the map stays live during a delivery
  const riderId = loaded && isSignedIn && isDriver ? user.id : null;
  const locationAllowed = useLocationReporting(riderId);
  useJobAlerts(riderId);

  useEffect(() => {
    if (!loaded) return;
    if (!isSignedIn) {
      if (group === "(tabs)" || group === "scanner" || group === "signature") router.replace("/(auth)/sign-in");
    } else if (isDriver && group === "(auth)") {
      router.replace("/(tabs)");
    }
  }, [loaded, isSignedIn, isDriver, group, router]);

  const denied = loaded && isSignedIn && !isDriver;
  useEffect(() => {
    if (!denied) return;
    Alert.alert("Drivers only", "This account isn't set up as a driver. Ask dispatch to give you driver access, then sign in again.", [{ text: "OK", onPress: () => void signOut() }], { cancelable: false });
  }, [denied, signOut]);

  useEffect(() => {
    if (loaded && !isSignedIn) void clearTaskCache();
  }, [loaded, isSignedIn]);

  if (!loaded) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#efece7" }}>
        <ActivityIndicator size="large" color="#b03503" />
      </View>
    );
  }

  return (
    <OutboxProvider userId={riderId}>
      {/* For the light sign-in screens. The jobs list, further down, sets its own */}
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="scanner" options={{ presentation: "fullScreenModal", animation: "fade" }} />
        {/* A swipe down would close the sheet while the customer is signing */}
        <Stack.Screen name="signature" options={{ presentation: "fullScreenModal", gestureEnabled: false }} />
      </Stack>
      {isDriver && !locationAllowed && group === "(tabs)" && (
        <TouchableOpacity accessibilityRole="button" onPress={() => void Linking.openSettings()} style={{ backgroundColor: "#fef3c7", padding: 14, paddingBottom: 14 + insets.bottom }}>
          <Text style={{ color: "#451a03", fontWeight: "700", textAlign: "center" }}>Location is off, so dispatch and customers can&apos;t see you. Tap to turn it on.</Text>
        </TouchableOpacity>
      )}
    </OutboxProvider>
  );
}

export default function RootLayout() {
  const [fontReady, fontError] = useFonts({ ArchivoCondensed: require("../assets/fonts/ArchivoCondensed-ExtraBold.ttf") });
  const ready = fontReady || fontError !== null; // without the font, the phone's own is used
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    // The resource cache lets a signed-in rider open the app without a signal
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache} __experimental_resourceCache={resourceCache}>
      <ClerkLoaded>
        <SafeAreaProvider>
          <InitialLayout />
        </SafeAreaProvider>
      </ClerkLoaded>
    </ClerkProvider>
  );
}
