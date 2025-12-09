import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, Linking, Platform, Modal, Alert, TextInput } from 'react-native';
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useLocalSearchParams, Stack, useRouter, useFocusEffect, Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { 
    Package, MapPin, User, Phone, CheckCircle, Truck, 
    ChevronLeft, Archive, PackageCheck, FileText, CreditCard, 
    Navigation, AlertTriangle, X, Smartphone, Check, QrCode
} from 'lucide-react-native';
import { io, Socket } from 'socket.io-client';

import { useShipmentApi } from '@/hooks/useShipmentApi';
import { Shipment } from '@/types';
import { Config } from '@/constants/Config';

// --- MAP HELPER ---
const openMap = (address: string) => {
  const scheme = Platform.select({ ios: 'maps:0,0?q=', android: 'geo:0,0?q=' });
  const label = encodeURIComponent(address);
  const url = Platform.select({
    ios: `${scheme}${label}`,
    android: `${scheme}${label}`
  });
  if (url) Linking.openURL(url);
};

const handleCall = (phoneNumber?: string | null) => {
    if (phoneNumber) Linking.openURL(`tel:${phoneNumber}`);
};

const SectionHeader = ({ title, icon: Icon }: { title: string, icon: any }) => (
    <View className="flex-row items-center mb-3">
        <Icon size={18} color="#64748b" />
        <Text className="text-sm font-bold text-slate-600 ml-2 uppercase">{title}</Text>
    </View>
);

const DetailRow = ({ 
    label, value, isPhone = false, isLast = false, hasAction = false, onAction = () => {}
}: any) => (
  <View className={`flex-row justify-between items-start py-3 ${!isLast ? 'border-b border-slate-100' : ''}`}>
    <Text className="text-sm text-slate-500 font-medium w-[30%] pt-1">{label}</Text>
    <View className="flex-1 flex-row justify-end items-center flex-wrap">
        {isPhone && value ? (
            <TouchableOpacity onPress={() => handleCall(value)} className="flex-row items-center bg-blue-50 px-2.5 py-1.5 rounded-md">
                <Text className="text-blue-600 font-semibold text-sm">{value}</Text>
                <Phone size={12} color="#2563eb" style={{ marginLeft: 6 }} />
            </TouchableOpacity>
        ) : (
            <Text className="text-slate-900 font-semibold text-sm text-right leading-5">{value || 'N/A'}</Text>
        )}
        {hasAction && value && (
            <TouchableOpacity onPress={onAction} className="ml-3 bg-blue-50 p-2 rounded-full mt-0.5">
                <Navigation size={14} color="#2563eb" />
            </TouchableOpacity>
        )}
    </View>
  </View>
);

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  
  const { getShipmentDetails, updateStatus, initiatePayment } = useShipmentApi();

  const [task, setTask] = useState<Shipment | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Payment State
  const [paymentStatus, setPaymentStatus] = useState<string>('Pending');
  const [paymentPhone, setPaymentPhone] = useState('');
  const [isPayLoading, setIsPayLoading] = useState(false);
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [updating, setUpdating] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  // --- 1. FETCH TASK DETAILS ---
  useFocusEffect(
    useCallback(() => {
        if (!id) return;
        const fetchTask = async () => {
            if (!task) setIsLoading(true); 
            setError(null);
            try {
                const data = await getShipmentDetails(id);
                setTask(data);
                setPaymentStatus(data.paymentStatus || 'Pending');
                // Auto-fill phone number for payment
                setPaymentPhone(data.mpesaPhoneNumber || data.receiverPhone || '');
            } catch (err: any) {
                setError(err.message);
            } finally {
                setIsLoading(false);
            }
        };
        fetchTask();
    }, [id])
  );

  // --- 2. SOCKET LISTENER ---
  useEffect(() => {
    if (!checkoutId) return;

    // Use URL logic to handle trailing slashes safely
    const urlParts = Config.API_URL.split('/api');
    const socketBase = urlParts[0]; // Gets the base URL (e.g. https://ngrok...)
    
    socketRef.current = io(socketBase, {
      transports: ['websocket'],
      forceNew: true,
    });

    console.log("🔵 Driver Listening for Payment:", checkoutId);

    socketRef.current.on('payment_update', (data) => {
      console.log("📩 Signal:", data);
      
      if (data.checkoutRequestId === checkoutId) {
        if (data.status === 'success') {
          setPaymentStatus('Paid');
          setIsPayLoading(false);
          Alert.alert("✅ Payment Received", `Receipt: ${data.receipt}\nAmount: KES ${data.amount}`);
          setCheckoutId(null);
        } else {
          setPaymentStatus('Failed');
          setIsPayLoading(false);
          Alert.alert("❌ Failed", `Reason: ${data.reason}`);
          setCheckoutId(null);
        }
      }
    });

    return () => {
      socketRef.current?.disconnect();
    };
  }, [checkoutId]);

  // --- 3. ACTIONS ---
  const handleCollectPayment = async () => {
    if (!paymentPhone) {
        Alert.alert("Error", "Please enter a phone number");
        return;
    }

    setIsPayLoading(true);

    try {
        const response = await initiatePayment(id, paymentPhone, 1);
        setCheckoutId(response.checkoutRequestId);
        Alert.alert("Request Sent", "Tell the customer to check their phone for the PIN.");
    } catch (err: any) {
        setIsPayLoading(false);
        const msg = err.message || "Connection failed";
        Alert.alert("Payment Error", msg);
    }
  };

  const handleReportIssue = async (reason: string) => {
      setUpdating(true);
      try {
          await updateStatus(id, 'Failed', reason); 
          Alert.alert("Reported", `Issue reported. Task marked as failed.`);
          setShowIssueModal(false);
          router.back();
      } catch (err) {
          Alert.alert("Error", "Failed to update status.");
      } finally {
          setUpdating(false);
      }
  };

  if (isLoading && !task) {
    return (
      <SafeAreaView className="flex-1 justify-center items-center bg-slate-50">
        <ActivityIndicator size="large" color="#2563eb" />
      </SafeAreaView>
    );
  }

  if (error || !task) {
    return (
      <SafeAreaView className="flex-1 bg-slate-50 justify-center items-center p-6">
        <Text className="text-lg text-red-500 mb-6 text-center">{error || 'Task not found.'}</Text>
        <TouchableOpacity onPress={() => router.back()} className="py-3 px-6 bg-slate-100 rounded-lg">
            <Text className="text-slate-600 font-semibold">Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }
  
  const isDelivered = task.status === 'Delivered';
  const isFailed = task.status === 'Failed';
  const isPaid = paymentStatus === 'Paid';

  const getStatusIcon = (status: string) => {
    switch(status.toLowerCase()) {
        case 'delivered': return CheckCircle;
        case 'failed': return AlertTriangle;
        default: return Truck;
    }
  };

  const getScanButtonText = () => {
      switch(task.status) {
          case 'Pending': return 'Scan for Collection';
          case 'Collected': return 'Scan for Warehouse';
          case 'Warehouse': return 'Scan for Transit';
          case 'In Transit': return 'Scan for Delivery';
          default: return 'Scan';
      }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      <View className="flex-row items-center justify-between px-5 py-4 bg-white border-b border-slate-100">
        <TouchableOpacity onPress={() => router.back()} className="w-10 h-10 rounded-full bg-slate-100 items-center justify-center">
          <ChevronLeft size={24} color="#0f172a" />
        </TouchableOpacity>
        <Text className="text-lg font-bold text-slate-900">Shipment Details</Text>
        <View className="w-10" /> 
      </View>
      
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        
        {/* Status Banner */}
        <View className="flex-row justify-between items-center bg-white p-5 rounded-2xl mb-5 shadow-sm">
            <View>
                <Text className="text-xs font-bold text-slate-500 uppercase mb-1">Current Status</Text>
                <Text className={`text-xl font-extrabold ${isDelivered ? 'text-green-500' : isFailed ? 'text-red-500' : 'text-blue-600'}`}>
                    {task.status}
                </Text>
                {isFailed && task.failureReason && (
                    <Text className="text-sm text-red-400 font-medium mt-1">Reason: {task.failureReason}</Text>
                )}
            </View>
            <View className={`w-14 h-14 rounded-full items-center justify-center ${isDelivered ? 'bg-green-100' : isFailed ? 'bg-red-100' : 'bg-blue-50'}`}>
                {React.createElement(getStatusIcon(task.status), { 
                    size: 28, 
                    color: isDelivered ? '#10b981' : isFailed ? '#ef4444' : '#2563eb' 
                })}
            </View>
        </View>

        {/* PAYMENT COLLECTION SECTION */}
        {task.status !== 'Delivered' && task.status !== 'Failed' && (
            <View className={`p-5 rounded-2xl mb-5 shadow-sm border ${isPaid ? 'bg-emerald-50 border-emerald-100' : 'bg-white border-slate-100'}`}>
                <View className="flex-row justify-between items-center mb-4">
                    <View className="flex-row items-center">
                        <CreditCard size={20} color={isPaid ? "#059669" : "#64748b"} />
                        <Text className={`text-base font-bold ml-2 ${isPaid ? 'text-emerald-700' : 'text-slate-700'}`}>
                            {isPaid ? "Payment Complete" : "Collect Payment"}
                        </Text>
                    </View>
                    {isPaid ? (
                        <View className="bg-white rounded-full p-1"><Check size={16} color="#059669" /></View>
                    ) : (
                        <View className="bg-amber-100 px-2 py-1 rounded">
                            <Text className="text-amber-700 text-xs font-bold">UNPAID</Text>
                        </View>
                    )}
                </View>

                {isPaid ? (
                    <View>
                        <Text className="text-emerald-600 font-medium">Receipt confirmed via M-Pesa</Text>
                        <Text className="text-emerald-500 text-xs mt-1">Ref: {task.mpesaReceipt || 'N/A'}</Text>
                    </View>
                ) : (
                    <View>
                        <Text className="text-sm text-slate-500 mb-3">Enter customer phone to initiate STK Push:</Text>
                        <View className="flex-row gap-2">
                            <TextInput
                                value={paymentPhone}
                                onChangeText={setPaymentPhone}
                                placeholder="2547..."
                                keyboardType="phone-pad"
                                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-base text-slate-900"
                            />
                            <TouchableOpacity 
                                onPress={handleCollectPayment}
                                disabled={isPayLoading}
                                className={`justify-center items-center px-4 rounded-xl ${isPayLoading ? 'bg-slate-300' : 'bg-blue-600'}`}
                            >
                                {isPayLoading ? (
                                    <ActivityIndicator color="white" />
                                ) : (
                                    <Smartphone size={20} color="white" />
                                )}
                            </TouchableOpacity>
                        </View>
                        {isPayLoading && (
                            <Text className="text-xs text-blue-600 mt-2 text-center">
                                Waiting for customer to enter PIN...
                            </Text>
                        )}
                    </View>
                )}
            </View>
        )}

        {/* Sender Details (RESTORED) */}
        <View className="bg-white rounded-2xl p-4 mb-4 shadow-sm">
            <SectionHeader title="Sender Details" icon={Package} />
            <DetailRow label="Name" value={task.senderName || task.sender} />
            <DetailRow 
                label="Address" 
                value={task.pickupAddress} 
                hasAction={!!task.pickupAddress} 
                onAction={() => task.pickupAddress && openMap(task.pickupAddress)}
            />
            <DetailRow label="Phone" value={task.senderPhone} isPhone isLast />
        </View>

        {/* Receiver Details */}
        <View className="bg-white rounded-2xl p-4 mb-4 shadow-sm">
            <SectionHeader title="Receiver Details" icon={User} />
            <DetailRow label="Name" value={task.receiverName} />
            <DetailRow label="Phone" value={task.receiverPhone} isPhone />
            <DetailRow 
                label="Destination" 
                value={task.destination} 
                isLast 
                hasAction={!!task.destination} 
                onAction={() => openMap(task.destination)} 
            />
        </View>

        {/* Package & Instructions */}
        <View className="bg-white rounded-2xl p-4 mb-4 shadow-sm">
            <SectionHeader title="Package Info" icon={FileText} />
            <DetailRow label="Tracking ID" value={task.trackingNumber} />
            <DetailRow label="Type" value={task.packageType || task.type || 'Standard'} />
            <DetailRow 
                label="Instructions" 
                value={task.specialInstructions} 
                isLast={!task.amount} 
            />
        </View>

      </ScrollView>

      {/* Footer Actions */}
      {!isDelivered && !isFailed && (
          <View className="absolute bottom-0 left-0 right-0 bg-white p-5 pb-8 border-t border-slate-100 flex-row gap-3">
            <TouchableOpacity 
                onPress={() => setShowIssueModal(true)}
                className="flex-1 items-center justify-center bg-red-50 border border-red-200 py-4 rounded-xl"
            >
                <AlertTriangle size={24} color="#ef4444" />
                <Text className="text-red-600 text-sm font-bold mt-1">Report Issue</Text>
            </TouchableOpacity>

            <Link 
              href={{
                pathname: "/scanner",
                params: { shipmentId: task.id, trackingNumber: task.trackingNumber, currentStatus: task.status }
              }} 
              asChild
            >
              <TouchableOpacity className="flex-[3] flex-row items-center justify-center bg-blue-600 py-4 rounded-xl shadow-md shadow-blue-200">
                <QrCode size={24} color="white" style={{ marginRight: 10 }} />
                <Text className="text-white text-lg font-bold">
                    {getScanButtonText()}
                </Text>
              </TouchableOpacity>
            </Link>
          </View>
      )}

      {/* Report Issue Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={showIssueModal}
        onRequestClose={() => setShowIssueModal(false)}
      >
        <View className="flex-1 justify-end bg-black/50">
            <View className="bg-white rounded-t-3xl p-6">
                <View className="flex-row justify-between items-center mb-6">
                    <Text className="text-xl font-bold text-slate-900">Report Delivery Issue</Text>
                    <TouchableOpacity onPress={() => setShowIssueModal(false)} className="p-2 bg-slate-100 rounded-full">
                        <X size={20} color="#64748b" />
                    </TouchableOpacity>
                </View>

                <View className="gap-3 mb-8">
                    {["Customer Unavailable", "Wrong Address", "Gate Locked", "Refused"].map((reason) => (
                        <TouchableOpacity 
                            key={reason}
                            onPress={() => handleReportIssue(reason)}
                            className="p-4 bg-slate-50 border border-slate-200 rounded-xl"
                        >
                            <Text className="text-slate-700 font-semibold text-base">{reason}</Text>
                        </TouchableOpacity>
                    ))}
                </View>

                {updating && (
                    <View className="absolute inset-0 bg-white/80 justify-center items-center rounded-t-3xl">
                        <ActivityIndicator size="large" color="#ef4444" />
                    </View>
                )}
            </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}