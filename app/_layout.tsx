import { ClerkProvider, ClerkLoaded, useAuth } from "@clerk/clerk-expo";
import { Slot, useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "../global.css";
import { tokenCache } from "@/utils/cache"; 

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey) {
  throw new Error(
    "Missing Publishable Key. Please set EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY in your .env"
  );
}

function InitialLayout() {
  const { isLoaded, isSignedIn } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isLoaded) return;

    const inTabsGroup = segments[0] === "(tabs)";
    const inAuthGroup = segments[0] === "(auth)";

    console.log("Auth Check:", { isSignedIn, inTabsGroup, inAuthGroup });

    if (isSignedIn && !inTabsGroup) {
      // User is signed in, redirect to dashboard
      router.replace("/(tabs)");
    } else if (!isSignedIn && inTabsGroup) {
      // User is NOT signed in, redirect to sign-in
      router.replace("/(auth)/sign-in");
    } else if (!isSignedIn && !inAuthGroup && !inTabsGroup) {
      // Catch-all for root: Send to Sign In
      router.replace("/(auth)/sign-in");
    }
  }, [isSignedIn, isLoaded, segments]);

  // 1. Loading State (Wait for Clerk)
  if (!isLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#f8fafc" }}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  // 2. ANTI-FLICKER BLOCK:
  // If user is NOT signed in, but somehow we are trying to render the (tabs) group,
  // show a spinner instead of the Dashboard. This prevents the crash/flicker.
  const inTabsGroup = segments[0] === "(tabs)";
  if (!isSignedIn && inTabsGroup) {
      return (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#f8fafc" }}>
            <ActivityIndicator size="large" color="#2563eb" />
        </View>
      );
  }

  return <Slot />;
}

export default function RootLayout() {
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <ClerkLoaded>
        <SafeAreaProvider>
          <InitialLayout />
        </SafeAreaProvider>
      </ClerkLoaded>
    </ClerkProvider>
  );
}