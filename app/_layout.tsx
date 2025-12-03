import { ClerkProvider, ClerkLoaded, useAuth, useUser } from "@clerk/clerk-expo";
import { Slot, useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View, Alert } from "react-native";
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
  const { isLoaded: isAuthLoaded, isSignedIn, signOut } = useAuth();
  const { user, isLoaded: isUserLoaded } = useUser();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    // Wait for both Auth and User data to load before making decisions
    if (!isAuthLoaded || !isUserLoaded) return;

    const inTabsGroup = segments[0] === "(tabs)";
    const inAuthGroup = segments[0] === "(auth)";

    console.log("Auth Check:", { isSignedIn, inTabsGroup, inAuthGroup });

    if (isSignedIn) {
      // --- IMPORTANT: ROLE CHECK RESTORED ---
      const role = user?.publicMetadata?.role;

      if (role !== "driver") {
        Alert.alert(
          "Access Denied",
          "This app is strictly for Drivers. Please use the Customer Portal or Admin Dashboard.",
          [
            { text: "OK", onPress: () => signOut() }
          ]
        );
        return;
      }
      // --------------------------------------

      if (!inTabsGroup) {
        // User is signed in and verified as driver, redirect to dashboard
        router.replace("/(tabs)");
      }
    } else if (!isSignedIn) {
      // User is NOT signed in
      if (inTabsGroup) {
        router.replace("/(auth)/sign-in");
      } else if (!inAuthGroup && !inTabsGroup) {
        // Catch-all for root: Send to Sign In
        router.replace("/(auth)/sign-in");
      }
    }
  }, [isSignedIn, isAuthLoaded, isUserLoaded, segments, user]);

  // 1. Loading State (Wait for Clerk Auth AND User Data)
  if (!isAuthLoaded || !isUserLoaded) {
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