import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Link } from 'expo-router';
import { MapPin, CheckCircle, Truck, Box, Clock, Archive, PackageCheck, AlertCircle } from 'lucide-react-native';
import { Shipment } from '@/types';

interface TaskItemProps {
  item: Shipment;
}

export const TaskItem = ({ item }: TaskItemProps) => {
  
  const getStatusColor = (status: string) => {
    switch(status.toLowerCase()) {
        case 'delivered': return '#10b981'; // Green
        case 'in transit': return '#2563eb'; // Blue
        case 'warehouse': return '#8b5cf6'; // Violet
        case 'collected': return '#0ea5e9'; // Sky Blue
        case 'pending': return '#f59e0b'; // Orange
        case 'failed': return '#ef4444'; // Red <--- NEW
        default: return '#64748b'; // Slate
    }
  };

  const getStatusIcon = (status: string) => {
      switch(status.toLowerCase()) {
        case 'delivered': return <CheckCircle size={24} color="#10b981" />;
        case 'in transit': return <Truck size={24} color="#2563eb" />;
        case 'warehouse': return <Archive size={24} color="#8b5cf6" />;
        case 'collected': return <PackageCheck size={24} color="#0ea5e9" />;
        case 'failed': return <AlertCircle size={24} color="#ef4444" />; // <--- NEW
        default: return <Box size={24} color="#f59e0b" />;
      }
  };

  // ... (Keep the formatTime, dateToDisplay, timeString, getTimeLabel logic exactly as before) ...
  const formatTime = (dateString?: string) => {
    if (!dateString) return null;
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return null;
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };

  const isDelivered = item.status === 'Delivered';
  const dateToDisplay = item.status !== 'Pending' ? item.updatedAt : item.createdAt;
  const timeString = formatTime(dateToDisplay);

  const getTimeLabel = () => {
      if (isDelivered) return 'Delivered ';
      if (item.status === 'Failed') return 'Attempted '; // <--- NEW
      if (item.status === 'In Transit') return 'Departed ';
      if (item.status === 'Warehouse') return 'Stored ';
      if (item.status === 'Collected') return 'Picked up ';
      return 'Posted ';
  };

  return (
    <Link href={{ pathname: "/(tabs)/[id]", params: { id: item.id } }} asChild>
      <TouchableOpacity className="bg-white flex-row items-center p-4 mb-3 rounded-2xl border border-slate-100 shadow-sm">
        <View 
            className="p-3 rounded-xl mr-4" 
            style={{ backgroundColor: getStatusColor(item.status) + '15' }}
        >
          {getStatusIcon(item.status)}
        </View>

        <View className="flex-1">
          <View className="flex-row justify-between items-center mb-1.5">
            <Text className="text-base font-bold text-slate-900 flex-1 mr-2">{item.trackingNumber}</Text>
            {timeString && (
                <View className="flex-row items-center bg-slate-50 px-2 py-1 rounded-md">
                    <Clock size={10} color="#64748b" style={{ marginRight: 4 }} />
                    <Text className="text-xs text-slate-500 font-semibold">
                        {getTimeLabel()}{timeString}
                    </Text>
                </View>
            )}
          </View>

          <View className="flex-row items-center mb-1">
            <MapPin size={14} color="#64748b" />
            <Text className="text-sm text-slate-500 ml-1.5 flex-1" numberOfLines={1}>
                {item.destination}
            </Text>
          </View>
          {item.receiverName && (
             <Text className="text-xs text-slate-400 mt-0.5">To: {item.receiverName}</Text>
          )}
        </View>

        <View className="ml-2">
            <View 
                className="px-2.5 py-1 rounded-full border"
                style={{ borderColor: getStatusColor(item.status) }}
            >
                <Text 
                    className="text-[10px] font-bold uppercase"
                    style={{ color: getStatusColor(item.status) }}
                >
                    {item.status}
                </Text>
            </View>
        </View>
      </TouchableOpacity>
    </Link>
  );
};