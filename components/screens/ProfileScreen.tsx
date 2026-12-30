import { Ionicons } from "@expo/vector-icons";
import { useAuth, useUser } from "@clerk/expo";
import Constants from "expo-constants";
import React, { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  Alert,
  Image,
  Linking,
  Text,
  TouchableOpacity,
  View,
  Platform,
  KeyboardAvoidingView,
  ScrollView // <--- Switched to standard ScrollView
} from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { useOutbox } from "@/hooks/useOutbox";
import { useShipmentApi } from "@/hooks/useShipmentApi";
import { forgetPushToken } from "@/lib/pushToken";
import { clearTaskCache } from "@/lib/taskCache";

interface ProfileFormData {
  firstName: string;
  lastName: string;
}

export default function ProfileScreen() {
  const { signOut } = useAuth();
  const { removePushToken } = useShipmentApi();
  const unsent = useOutbox().state.entries.length;
  const { user, isLoaded } = useUser();

  const [editMode, setEditMode] = useState(false);
  const [loading, setLoading] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<ProfileFormData>({
    defaultValues: {
      firstName: user?.firstName || "",
      lastName: user?.lastName || "",
    },
  });

  const handleSignOut = () => {
    Alert.alert("Sign Out", unsent ? "Some of your work hasn't been sent yet. It stays on this phone, and is sent only when you sign in here again." : "Are you sure you want to sign out?", [
      {
        text: "Cancel",
        style: "cancel",
      },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          try {
            await forgetPushToken(removePushToken); // needs the session, so it comes first
            await clearTaskCache();
            await signOut();
          } catch {
            Alert.alert("Couldn't sign out", "Check your connection and try again.");
          }
        },
      },
    ]);
  };

  const onSubmit = async (data: ProfileFormData) => {
    if (!user) return;

    setLoading(true);
    try {
      await user.update({
        firstName: data.firstName,
        lastName: data.lastName,
      });
      setEditMode(false);
      Alert.alert("Success", "Profile updated successfully!");
    } catch {
      Alert.alert("Error", "Failed to update profile. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const getInitials = () => {
    if (!user) return "";
    const first = user.firstName?.[0] || "";
    const last = user.lastName?.[0] || "";
    return `${first}${last}`.toUpperCase();
  };

  if (!isLoaded) {
    return (
      <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#efece7' }}>
        <Text style={{ color: '#57514b' }}>Loading profile...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#efece7' }} edges={['top']}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView 
          contentContainerStyle={{ paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
            {/* Header Background */}
            <View className="bg-brand h-56 absolute top-0 left-0 right-0" />

            {/* Profile Card */}
            <View className="px-6 pt-24 mb-6">
                <View className="bg-white rounded-2xl p-6 shadow-sm shadow-stone-200 items-center -mt-4">
                    <View className="relative -mt-16 mb-4">
                        {user?.imageUrl ? (
                            <Image
                            source={{ uri: user.imageUrl }}
                            className="w-28 h-28 rounded-full border-4 border-white"
                            />
                        ) : (
                            <View className="w-28 h-28 rounded-full bg-stone-800 items-center justify-center border-4 border-white">
                            <Text className="font-display text-white text-4xl">
                                {getInitials()}
                            </Text>
                            </View>
                        )}
                        <View className="absolute bottom-0 right-0 bg-green-500 w-6 h-6 rounded-full border-2 border-white" />
                    </View>
                    
                    <Text className="font-display text-3xl text-ink">
                        {user?.fullName || "Driver"}
                    </Text>
                    <Text className="text-stone-500 text-base mb-4">
                        {user?.primaryEmailAddress?.emailAddress}
                    </Text>

                    {/* Driver Badge */}
                    <View className="flex-row items-center bg-brand-soft px-3 py-1.5 rounded-full">
                        <Ionicons name="shield-checkmark" size={16} color="#b03503" />
                        <Text className="text-brand-strong font-semibold ml-1.5 text-xs uppercase tracking-wide">
                            Verified Driver
                        </Text>
                    </View>
                </View>
            </View>

            {/* Profile Form */}
            <View className="px-6">
                <View className="bg-white rounded-2xl p-6 mb-6 shadow-sm shadow-stone-200">
                <View className="flex-row items-center justify-between mb-6">
                    <Text className="text-lg font-bold text-ink">
                    Personal Information
                    </Text>
                    <TouchableOpacity
                    onPress={() => {
                        if (editMode) {
                        setEditMode(false);
                        reset({
                            firstName: user?.firstName || "",
                            lastName: user?.lastName || "",
                        });
                        } else {
                        setEditMode(true);
                        }
                    }}
                    className="p-2 bg-stone-50 rounded-full"
                    >
                    <Ionicons
                        name={editMode ? "close" : "create-outline"}
                        size={20}
                        color="#b03503"
                    />
                    </TouchableOpacity>
                </View>

                {editMode ? (
                    <View>
                    <View className="flex-row space-x-3 mb-2">
                        <View className="flex-1 mr-2">
                        <Controller
                            control={control}
                            name="firstName"
                            rules={{ required: "First name is required" }}
                            render={({ field: { onChange, onBlur, value } }) => (
                            <Input
                                label="First Name"
                                placeholder="Enter first name"
                                value={value}
                                onChangeText={onChange}
                                onBlur={onBlur}
                                error={errors.firstName?.message}
                            />
                            )}
                        />
                        </View>
                        <View className="flex-1 ml-2">
                        <Controller
                            control={control}
                            name="lastName"
                            rules={{ required: "Last name is required" }}
                            render={({ field: { onChange, onBlur, value } }) => (
                            <Input
                                label="Last Name"
                                placeholder="Enter last name"
                                value={value}
                                onChangeText={onChange}
                                onBlur={onBlur}
                                error={errors.lastName?.message}
                            />
                            )}
                        />
                        </View>
                    </View>

                    <Button
                        title="Save Changes"
                        onPress={() => void handleSubmit(onSubmit)()}
                        loading={loading}
                    />
                    </View>
                ) : (
                    <View className="space-y-5">
                        <View className="flex-row items-center py-2 border-b border-stone-100">
                            <View className="w-8 items-center"><Ionicons name="person-outline" size={20} color="#57514b" /></View>
                            <View className="ml-3 flex-1">
                                <Text className="text-stone-400 text-xs uppercase">Full Name</Text>
                                <Text className="text-ink text-base font-medium mt-0.5">{user?.fullName}</Text>
                            </View>
                        </View>
                        <View className="flex-row items-center py-2 border-b border-stone-100">
                            <View className="w-8 items-center"><Ionicons name="mail-outline" size={20} color="#57514b" /></View>
                            <View className="ml-3 flex-1">
                                <Text className="text-stone-400 text-xs uppercase">Email Address</Text>
                                <Text className="text-ink text-base font-medium mt-0.5">{user?.primaryEmailAddress?.emailAddress}</Text>
                            </View>
                        </View>
                        <View className="flex-row items-center py-2">
                            <View className="w-8 items-center"><Ionicons name="calendar-outline" size={20} color="#57514b" /></View>
                            <View className="ml-3 flex-1">
                                <Text className="text-stone-400 text-xs uppercase">Joined Team</Text>
                                <Text className="text-ink text-base font-medium mt-0.5">
                                    {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : "N/A"}
                                </Text>
                            </View>
                        </View>
                    </View>
                )}
                </View>

                {/* Settings Actions */}
                <View className="bg-white rounded-2xl p-2 mb-6 shadow-sm shadow-stone-200">
                    <TouchableOpacity accessibilityRole="button" onPress={() => void Linking.openSettings()} className="flex-row items-center justify-between p-4 border-b border-stone-50">
                        <View className="flex-row items-center">
                            <View className="w-8 h-8 bg-brand-soft rounded-lg items-center justify-center mr-3">
                                <Ionicons name="notifications" size={18} color="#b03503" />
                            </View>
                            <Text className="text-stone-700 font-semibold text-base">Notifications</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color="#d6d3d1" />
                    </TouchableOpacity>

                    <TouchableOpacity accessibilityRole="button" onPress={() => void Linking.openSettings()} className="flex-row items-center justify-between p-4 border-b border-stone-50">
                        <View className="flex-row items-center">
                            <View className="w-8 h-8 bg-brand-soft rounded-lg items-center justify-center mr-3">
                                <Ionicons name="shield" size={18} color="#b03503" />
                            </View>
                            <Text className="text-stone-700 font-semibold text-base">Camera and location access</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color="#d6d3d1" />
                    </TouchableOpacity>

                    <TouchableOpacity accessibilityRole="button" onPress={() => void Linking.openURL("mailto:support@fp-courier.com").catch(() => Alert.alert("No email app", "Write to support@fp-courier.com"))} className="flex-row items-center justify-between p-4">
                        <View className="flex-row items-center">
                            <View className="w-8 h-8 bg-brand-soft rounded-lg items-center justify-center mr-3">
                                <Ionicons name="headset" size={18} color="#b03503" />
                            </View>
                            <Text className="text-stone-700 font-semibold text-base">Help & Support</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color="#d6d3d1" />
                    </TouchableOpacity>
                </View>

                {/* Sign Out */}
                <View className="mb-8">
                    <Button title="Sign Out" variant="outline" onPress={handleSignOut} />
                    <Text className="text-center text-stone-400 text-xs mt-4">
                        Version {Constants.expoConfig?.version} • F & P Inc.
                    </Text>
                </View>
            </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}