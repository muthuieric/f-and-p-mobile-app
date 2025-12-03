import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, Linking, Platform, Modal, Alert } from 'react-native';
import React, { useState, useCallback } from 'react';
import { useLocalSearchParams, Stack, Link, useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { 
    Package, MapPin, User, Phone, CheckCircle, Truck, QrCode, 
    ChevronLeft, Archive, PackageCheck, FileText, CreditCard, 
    Navigation, AlertTriangle, X
} from 'lucide-react-native';

import { useShipmentApi } from '@/hooks/useShipmentApi';
import { Shipment } from '@/types';

// --- 1. MAP HELPER ---
const openMap = (address: string) => {
  const scheme = Platform.select({ ios: 'maps:0,0?q=', android: 'geo:0,0?q=' });
  // Encode address to ensure spaces/characters work in URL
  const label = encodeURIComponent(address);
  const url = Platform.select({
    ios: `${scheme}${label}`,
    android: `${scheme}${label}`
  });

  if (url) {
      Linking.openURL(url);
  }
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

// --- FIXED DETAIL ROW ---
const DetailRow = ({ 
    label, 
    value, 
    isPhone = false, 
    isLast = false,
    hasAction = false,
    onAction = () => {}
}: { label: string, value: string | null | undefined, isPhone?: boolean, isLast?: boolean, hasAction?: boolean, onAction?: () => void }) => (
  // Changed items-center to items-start for better multi-line text alignment
  <View className={`flex-row justify-between items-start py-3 ${!isLast ? 'border-b border-slate-100' : ''}`}>
    {/* Label takes ~30% width to prevent squashing */}
    <Text className="text-sm text-slate-500 font-medium w-[30%] pt-1">{label}</Text>
    
    {/* Value takes remaining space with flex-1 */}
    <View className="flex-1 flex-row justify-end items-center flex-wrap">
        {isPhone && value ? (
            <TouchableOpacity onPress={() => handleCall(value)} className="flex-row items-center bg-blue-50 px-2.5 py-1.5 rounded-md">
                <Text className="text-blue-600 font-semibold text-sm">{value}</Text>
                <Phone size={12} color="#2563eb" style={{ marginLeft: 6 }} />
            </TouchableOpacity>
        ) : (
            // Removed max-w-[60%], added flex-1 and leading-5 for better spacing
            <Text className="text-slate-900 font-semibold text-sm text-right leading-5">{value || 'N/A'}</Text>
        )}
        
        {/* Navigation/Action Button */}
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
  const { getShipmentDetails, updateStatus } = useShipmentApi();

  const [task, setTask] = useState<Shipment | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Issue Modal State
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [updating, setUpdating] = useState(false);

  useFocusEffect(
    useCallback(() => {
        if (!id) return;
        const fetchTask = async () => {
            if (!task) setIsLoading(true); 
            setError(null);
            try {
                const data = await getShipmentDetails(id);
                setTask(data);
            } catch (err: any) {
                setError(err.message);
            } finally {
                setIsLoading(false);
            }
        };
        fetchTask();
    }, [id])
  );

  const handleReportIssue = async (reason: string) => {
      setUpdating(true);
      try {
          await updateStatus(id, 'Failed', reason); 
          Alert.alert("Reported", `Issue "${reason}" reported. Task marked as failed.`);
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

  const getStatusIcon = (status: string) => {
    switch(status.toLowerCase()) {
        case 'delivered': return CheckCircle;
        case 'failed': return AlertTriangle;
        case 'in transit': return Truck;
        case 'warehouse': return Archive;
        case 'collected': return PackageCheck;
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

      {/* Header */}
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

        {/* Sender Details */}
        <View className="bg-white rounded-2xl p-4 mb-4 shadow-sm">
            <SectionHeader title="Sender Details" icon={Package} />
            <DetailRow label="Name" value={task.sender} />
            <DetailRow 
                label="Address" 
                value={task.pickupAddress} 
                hasAction={!!task.pickupAddress} 
                onAction={() => task.pickupAddress && openMap(task.pickupAddress)}
            />
            <DetailRow label="Phone" value={task.senderPhone} isPhone isLast />
        </View>

        {/* Package & Instructions */}
        <View className="bg-white rounded-2xl p-4 mb-4 shadow-sm">
            <SectionHeader title="Package Info" icon={FileText} />
            <DetailRow label="Tracking ID" value={task.trackingNumber} />
            <DetailRow label="Type" value={task.packageType || task.type || 'Standard'} />
            <DetailRow label="Instructions" value={task.instructions} isLast={!task.amount} />
            
            {/* Payment Section */}
            {task.amount ? (
                <>
                    <View className="h-px bg-slate-100 my-3" />
                    <SectionHeader title="Payment" icon={CreditCard} />
                    <DetailRow label="Amount" value={`$${task.amount}`} />
                    <DetailRow label="Method" value={task.paymentMethod} />
                    <DetailRow label="Status" value={task.paymentStatus} isLast />
                </>
            ) : null}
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
                pathname: "/(tabs)/scanner",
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
                    {[
                        "Customer Unavailable", 
                        "Wrong Address / Location", 
                        "Gate Locked / No Access", 
                        "Package Refused", 
                        "Package Damaged"
                    ].map((reason) => (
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