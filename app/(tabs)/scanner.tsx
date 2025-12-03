import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState, useEffect } from 'react';
import { View, Text, Alert, ActivityIndicator, AppState, BackHandler, TouchableOpacity } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Button from "@/components/ui/Button"; // Assumed to be NativeWind ready or compatible
import { useShipmentApi } from '@/hooks/useShipmentApi';

export default function ScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isMounted, setIsMounted] = useState(true);
  
  const isFocused = useIsFocused();
  const [isAppActive, setIsAppActive] = useState(true);

  const { updateStatus } = useShipmentApi();
  const { shipmentId, trackingNumber, currentStatus } = useLocalSearchParams<{ shipmentId: string, trackingNumber: string, currentStatus: string }>();
  const router = useRouter();

  const safeExit = (targetRoute?: string, params?: any) => {
    setIsMounted(false); 
    setTimeout(() => {
        if (targetRoute) {
            router.replace({ pathname: targetRoute as any, params });
        } else {
            router.back();
        }
    }, 100); 
  };

  // --- FIXED BACK HANDLER (Prevents Crash) ---
  useEffect(() => {
    if (!isFocused) return;

    const onBackPress = () => { 
        safeExit(); 
        return true; 
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [isFocused]);

  useEffect(() => {
    if (isFocused) {
      setScanned(false);
      setIsLoading(false);
      setIsMounted(true);
    }
  }, [isFocused]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      setIsAppActive(nextAppState === 'active');
    });
    return () => subscription.remove();
  }, []);

  if (!permission) return <View className="flex-1 bg-black" />;
  
  if (!permission.granted) {
    return (
      <SafeAreaView className="flex-1 bg-slate-50 justify-center p-5">
        <View className="items-center p-6 bg-white rounded-2xl shadow-sm">
          <View className="w-20 h-20 rounded-full bg-blue-50 items-center justify-center mb-5">
            <Ionicons name="camera" size={40} color="#2563eb" />
          </View>
          <Text className="text-xl font-bold text-slate-900 mb-2 text-center">Camera Access Needed</Text>
          <Text className="text-base text-slate-500 text-center mb-6">
            We need permission to access your camera to scan tracking barcodes.
          </Text>
          <Button onPress={requestPermission} title="Grant Permission" />
        </View>
      </SafeAreaView>
    );
  }
  
  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);

    if (data !== trackingNumber) {
      Alert.alert(
        'Wrong Package', 
        `Expected: ${trackingNumber}\nScanned: ${data}`,
        [{ text: 'Try Again', onPress: () => setScanned(false) }]
      );
      return;
    }

    setIsLoading(true);

    let nextStatus = '';
    const s = currentStatus?.toLowerCase();

    if (s === 'pending') nextStatus = 'Collected';
    else if (s === 'collected') nextStatus = 'Warehouse';
    else if (s === 'warehouse') nextStatus = 'In Transit';
    else if (s === 'in transit') nextStatus = 'Delivered';
    else {
      Alert.alert('Status Info', `This package is already ${currentStatus}.`);
      setIsLoading(false);
      safeExit();
      return;
    }

    try {
      await updateStatus(shipmentId, nextStatus);

      if (nextStatus === 'Delivered') {
        safeExit('/(tabs)/signature', { shipmentId, trackingNumber });
      } else {
        Alert.alert(
            'Success', 
            `Status updated to: ${nextStatus}`,
            [{ text: 'OK', onPress: () => safeExit() }] 
        );
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'An unknown error occurred.');
      setScanned(false);
    } finally {
      setIsLoading(false);
    }
  };

  const showCamera = isFocused && isAppActive && isMounted;

  return (
    <View className="flex-1 bg-black">
      <Stack.Screen options={{ title: `Scan ${trackingNumber}`, headerBackTitle: 'Back' }} />
      
      {showCamera && (
        <CameraView
            onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
            barcodeScannerSettings={{ barcodeTypes: ["qr", "code128"] }}
            className="absolute inset-0"
        />
      )}

      {/* Overlay UI */}
      <View className="absolute inset-0 justify-center items-center">
        <View className="w-64 h-64 relative">
            {/* Corners */}
            <View className="absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 border-blue-600" />
            <View className="absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 border-blue-600" />
            <View className="absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 border-blue-600" />
            <View className="absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 border-blue-600" />
        </View>
        <View className="mt-8 bg-black/60 px-4 py-2 rounded-full">
            <Text className="text-white text-base font-semibold">
                Scanning for: {
                    currentStatus === 'Pending' ? 'Collection' :
                    currentStatus === 'Collected' ? 'Warehouse Entry' :
                    currentStatus === 'Warehouse' ? 'Transit' :
                    'Delivery'
                }
            </Text>
        </View>
      </View>

      {/* Loading Overlay */}
      {isLoading && (
        <View className="absolute inset-0 bg-black/70 justify-center items-center">
          <ActivityIndicator size="large" color="#ffffff" />
          <Text className="text-white mt-4 text-lg font-semibold">Updating Status...</Text>
        </View>
      )}
    </View>
  );
}