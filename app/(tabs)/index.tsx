import { 
  Text, View, FlatList, TouchableOpacity, StatusBar, 
  ActivityIndicator, TextInput, ScrollView 
} from 'react-native';
import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RefreshCw, Search, Package } from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import { useUser } from '@clerk/clerk-expo';
import * as Location from 'expo-location';
import { io, Socket } from 'socket.io-client';

import { useShipmentApi } from '@/hooks/useShipmentApi';
import { Config } from '@/constants/Config';
import { Shipment } from '@/types';
import { TaskItem } from '@/components/TaskItem';
import { FilterChip } from '@/components/FilterChip';

export default function Dashboard() {
  const { getDriverTasks } = useShipmentApi(); 
  const { user } = useUser();

  const [tasks, setTasks] = useState<Shipment[]>([]);
  const [isLoading, setIsLoading] = useState(true); 
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [driverDbId, setDriverDbId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState<"Today" | "Week" | "All">("Today");

  const socket = useRef<Socket | null>(null); 
  const locationSubscription = useRef<Location.LocationSubscription | null>(null);
  const tasksRef = useRef<Shipment[]>([]); 
  const isFetching = useRef(false);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - 7);

    const filtered = tasks.filter(task => {
        const matchesStatus = statusFilter === "All" || task.status.toLowerCase() === statusFilter.toLowerCase();
        
        const q = searchQuery.toLowerCase();
        const matchesSearch = 
            task.trackingNumber.toLowerCase().includes(q) || 
            (task.destination && task.destination.toLowerCase().includes(q)) ||
            (task.receiverName && task.receiverName.toLowerCase().includes(q));

        let matchesDate = true;
        const dateToCheckStr = task.status === 'Delivered' ? task.updatedAt : task.createdAt;
        
        if (dateToCheckStr && dateFilter !== "All") {
            const dateToCheck = new Date(dateToCheckStr);
            if (dateFilter === "Today") {
                matchesDate = dateToCheck >= startOfToday;
            } else if (dateFilter === "Week") {
                matchesDate = dateToCheck >= startOfWeek;
            }
        }

        return matchesStatus && matchesSearch && matchesDate;
    });

    return filtered.sort((a, b) => {
        const isADelivered = a.status.toLowerCase() === 'delivered';
        const isBDelivered = b.status.toLowerCase() === 'delivered';
        if (isADelivered === isBDelivered) return 0;
        return isADelivered ? 1 : -1; 
    });
  }, [tasks, statusFilter, searchQuery, dateFilter]);

  const fetchTasks = useCallback(async (showLoader = false) => {
    if (isFetching.current) return;
    isFetching.current = true;
    if (showLoader) setIsLoading(true);
    setError(null);
    try {
      const { tasks: fetchedTasks, driverId } = await getDriverTasks();
      setTasks(fetchedTasks || []);
      if (driverId) setDriverDbId(driverId);
    } catch (err: any) {
      console.log(`[Dashboard] Fetch error:`, err.message);
      if (showLoader) setError("Could not load tasks.");
    } finally {
      setIsLoading(false);
      isFetching.current = false;
    }
  }, [getDriverTasks]); 

  useEffect(() => {
    if (user) fetchTasks(true);
  }, [user]); 

  useFocusEffect(
    useCallback(() => {
        if (user && !isLoading) fetchTasks(false);
    }, [])
  );

  const onRefresh = async () => {
    setIsRefreshing(true);
    await fetchTasks(false);
    setIsRefreshing(false);
  };

  useEffect(() => {
    if (!driverDbId) return; 
    if (socket.current) return;

    const initializeSocket = async () => {
      try {
        const newSocket = io(Config.SERVER_URL);
        socket.current = newSocket;
        newSocket.emit('joinDriverRoom', driverDbId);
        
        let { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;

        const sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 10 },
          (loc) => {
            const activeShipment = tasksRef.current.find(t => t.status === 'In Transit'); 
            newSocket.emit('driverLocationUpdate', {
                driverId: driverDbId,
                latitude: loc.coords.latitude,
                longitude: loc.coords.longitude,
                trackingNumber: activeShipment ? activeShipment.trackingNumber : null 
            });
          }
        );
        locationSubscription.current = sub;
      } catch (err) { console.error(err); }
    };
    initializeSocket();
    return () => {
      locationSubscription.current?.remove();
      socket.current?.disconnect();
      socket.current = null;
    };
  }, [driverDbId]); 

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <StatusBar barStyle="dark-content" />
      
      {/* Header */}
      <View className="flex-row justify-between items-center px-6 pt-5 pb-3 bg-white">
        <View>
            <Text className="text-2xl font-bold text-slate-900">Hello, {user?.firstName || 'Driver'}</Text>
            <Text className="text-sm text-slate-500 mt-1">
                {isLoading 
                    ? 'Syncing...' 
                    : `You have ${filteredTasks.length} tasks ${dateFilter !== 'All' ? 'for ' + dateFilter.toLowerCase() : ''}`}
            </Text>
        </View>
        <TouchableOpacity onPress={() => fetchTasks(true)} className="p-2 bg-blue-50 rounded-lg">
            <RefreshCw size={20} color="#2563eb" />
        </TouchableOpacity>
      </View>

      {/* Filter Container */}
      <View className="bg-white pb-4 border-b border-slate-100">
        <View className="flex-row items-center bg-slate-100 mx-6 px-3 h-11 rounded-xl mb-3">
            <Search size={20} color="#94a3b8" />
            <TextInput 
                placeholder="Search tracking ID..." 
                placeholderTextColor="#94a3b8"
                className="flex-1 ml-3 text-slate-900 h-full text-base"
                value={searchQuery}
                onChangeText={setSearchQuery}
            />
        </View>

        <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false} 
            className="px-6"
            contentContainerStyle={{ paddingRight: 40 }}
        >
            <View className="flex-row mr-4 pr-4 border-r border-slate-200">
                <FilterChip label="Tooday" active={dateFilter === "Today"} onPress={() => setDateFilter("Today")} />
                <FilterChip label="Week" active={dateFilter === "Week"} onPress={() => setDateFilter("Week")} />
                <FilterChip label="All" active={dateFilter === "All"} onPress={() => setDateFilter("All")} />
            </View>

            {[
              { id: 'All', label: 'All' },
              { id: 'Pending', label: 'To Pickup' },
              { id: 'Collected', label: 'Collected' },
              { id: 'Warehouse', label: 'In Warehouse' },
              { id: 'In Transit', label: 'In Transit' },
              { id: 'Delivered', label: 'Delivered' }
            ].map(filter => (
                 <FilterChip 
                    key={filter.id}
                    label={filter.label} 
                    active={statusFilter === filter.id} 
                    onPress={() => setStatusFilter(filter.id)} 
                 />
            ))}
        </ScrollView>
      </View>

      {/* Main Content */}
      {isLoading && !isRefreshing && tasks.length === 0 ? ( 
        <View className="flex-1 justify-center items-center mt-20">
             <ActivityIndicator size="large" color="#2563eb" />
        </View>
      ) : error ? (
        <View className="flex-1 justify-center items-center mt-20 px-6">
          <Text className="text-base text-red-500 text-center mb-4">{error}</Text>
          <TouchableOpacity onPress={() => fetchTasks(true)} className="bg-blue-600 py-3 px-6 rounded-lg">
            <Text className="text-white font-semibold">Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredTasks}
          renderItem={({ item }) => <TaskItem item={item} />}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16 }}
          onRefresh={onRefresh}
          refreshing={isRefreshing}
          ListEmptyComponent={() => (
            <View className="flex-1 justify-center items-center mt-20">
              <Package size={48} color="#cbd5e1" />
              <Text className="text-base text-slate-400 mt-3 font-semibold">No tasks found for {dateFilter.toLowerCase()}.</Text>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}