import { ClerkProvider, ClerkLoaded, useAuth, useUser } from "@clerk/clerk-expo";
import { Stack, useRouter, useSegments } from "expo-router";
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
    if (!isAuthLoaded || !isUserLoaded) return;

    const inTabsGroup = segments[0] === "(tabs)";
    const inAuthGroup = segments[0] === "(auth)";
    const isScannerOrSignature = segments[0] === "scanner" || segments[0] === "signature";

    if (isSignedIn) {
      const role = user?.publicMetadata?.role;
      if (role !== "driver") {
        Alert.alert("Access Denied", "Drivers only.", [{ text: "OK", onPress: () => signOut() }]);
        return;
      }

      // FIX: Only redirect to dashboard if user is in (auth) group (Login Page)
      // We ALLOW scanner and signature screens to stay open.
      if (inAuthGroup) {
        router.replace("/(tabs)");
      }
    } else if (!isSignedIn) {
      // If not logged in, kick out of Tabs/Scanner/Signature
      if (inTabsGroup || isScannerOrSignature) {
        router.replace("/(auth)/sign-in");
      }
    }
  }, [isSignedIn, isAuthLoaded, isUserLoaded, segments, user]);

  if (!isAuthLoaded || !isUserLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#f8fafc" }}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen 
        name="scanner" 
        options={{ 
          presentation: 'fullScreenModal',
          animation: 'fade',
          headerShown: false 
        }} 
      />
      <Stack.Screen 
        name="signature" 
        options={{ 
          presentation: 'modal',
          headerShown: false 
        }} 
      />
    </Stack>
  );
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