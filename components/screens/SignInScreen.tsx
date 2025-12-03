import { Ionicons } from "@expo/vector-icons";
import { useSignIn, useSSO } from "@clerk/clerk-expo";
import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  SafeAreaView,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  KeyboardAvoidingView,
  Platform,
  Alert
} from "react-native";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import SocialButton from "@/components/ui/SocialButton";

export const useWarmUpBrowser = () => {
  useEffect(() => {
    void WebBrowser.warmUpAsync();
    return () => {
      void WebBrowser.coolDownAsync();
    };
  }, []);
};

WebBrowser.maybeCompleteAuthSession();

interface SignInFormData {
  email?: string;
  password?: string;
  code?: string;
}

interface SignInScreenProps {
  onSignUp?: () => void;
}

export default function SignInScreen({ onSignUp }: SignInScreenProps) {
  useWarmUpBrowser();
  const { signIn, setActive, isLoaded } = useSignIn();
  const { startSSOFlow } = useSSO();
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(false);
  
  // New state to track if we are in the 2FA step
  const [pendingTwoFactor, setPendingTwoFactor] = useState(false);
  const [twoFactorStrategy, setTwoFactorStrategy] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
    setError,
  } = useForm<SignInFormData>({
    defaultValues: {
      email: "",
      password: "",
      code: "",
    },
  });

  const onSubmit = async (data: SignInFormData) => {
    if (!isLoaded) return;
    setLoading(true);

    try {
      // Step 1: Normal Login
      const signInAttempt = await signIn.create({
        identifier: data.email,
        password: data.password,
      });

      await handleSignInResponse(signInAttempt);
      
    } catch (err: any) {
      console.error("Login Error:", err);
      const msg = err.errors?.[0]?.message || err.message || "Login failed";
      Alert.alert("Login Failed", msg);
      setError("root", { message: msg });
    } finally {
      setLoading(false);
    }
  };

  const onVerifyTwoFactor = async (data: SignInFormData) => {
    if (!isLoaded || !data.code) return;
    setLoading(true);

    try {
      // Step 2: Submit 2FA Code
      const signInAttempt = await signIn.attemptSecondFactor({
        strategy: twoFactorStrategy as any || "phone_code",
        code: data.code,
      });

      await handleSignInResponse(signInAttempt);

    } catch (err: any) {
      console.error("2FA Error:", err);
      Alert.alert("Verification Failed", "Invalid code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignInResponse = async (signInAttempt: any) => {
    if (signInAttempt.status === "complete") {
      await setActive({ session: signInAttempt.createdSessionId });
      // Router redirect is handled by _layout.tsx
    } 
    else if (signInAttempt.status === "needs_second_factor") {
      // Detect available 2FA method
      const factor = signInAttempt.supportedSecondFactors?.find(
        (f: any) => f.strategy === "phone_code" || f.strategy === "email_code"
      );

      if (factor) {
        // Trigger the code to be sent
        await signIn.prepareSecondFactor({ strategy: factor.strategy, phoneNumberId: factor.phoneNumberId });
        setTwoFactorStrategy(factor.strategy);
        setPendingTwoFactor(true);
        Alert.alert("Security Check", `A verification code has been sent to your ${factor.strategy === 'phone_code' ? 'phone' : 'email'}.`);
      } else {
        Alert.alert("Error", "Unsupported 2FA method. Please disable 2FA in Clerk dashboard.");
      }
    } 
    else {
      console.error("Sign in status:", signInAttempt.status);
      Alert.alert("Authentication incomplete", `Status: ${signInAttempt.status}`);
    }
  };

  const handleSocialSignIn = useCallback(
    async (strategy: "oauth_google" | "oauth_github" | "oauth_apple") => {
      setSocialLoading(true);
      try {
        const redirectUrl = AuthSession.makeRedirectUri({
          path: '/oauth-native-callback',
        });

        const { createdSessionId, setActive } = await startSSOFlow({
          strategy,
          redirectUrl,
        });

        if (createdSessionId) {
          setActive!({ session: createdSessionId });
        }
      } catch (err: any) {
        console.error("Social sign in error:", err);
        if (err.code !== 'ERR_REQUEST_CANCELED') {
           Alert.alert("Social Login Error", err.message);
        }
      } finally {
        setSocialLoading(false);
      }
    },
    []
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}
        style={{ flex: 1 }}
      >
        <ScrollView className="px-6" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24 }}>
          
          {/* LOGO */}
          <View style={{ alignItems: 'center', paddingTop: 80, paddingBottom: 40 }}>
            <View style={{ width: 80, height: 80, backgroundColor: '#2563eb', borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
              <Ionicons name="cube" size={32} color="white" />
            </View>
            <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#0f172a', marginBottom: 8 }}>
              F & P
            </Text>
            <Text style={{ color: '#64748b', fontSize: 16 }}>
              Driver Companion App
            </Text>
          </View>

          {/* Form */}
          <View style={{ marginBottom: 24 }}>
            {!pendingTwoFactor ? (
              // --- STANDARD LOGIN FORM ---
              <>
                <Controller
                  control={control}
                  name="email"
                  rules={{
                    required: "Email is required",
                    pattern: {
                      value: /^\S+@\S+$/i,
                      message: "Invalid email address",
                    },
                  }}
                  render={({ field: { onChange, onBlur, value } }) => (
                    <Input
                      label="Work Email"
                      placeholder="driver@gmail.com"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      error={errors.email?.message}
                    />
                  )}
                />

                <Controller
                  control={control}
                  name="password"
                  rules={{ required: "Password is required" }}
                  render={({ field: { onChange, onBlur, value } }) => (
                    <Input
                      label="Password"
                      placeholder="Enter your password"
                      secureTextEntry={!showPassword}
                      rightIcon={showPassword ? "eye-off-outline" : "eye-outline"}
                      onRightIconPress={() => setShowPassword(!showPassword)}
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      error={errors.password?.message}
                    />
                  )}
                />

                <TouchableOpacity 
                  onPress={() => router.push("/(auth)/forgot-password")}
                  style={{ marginBottom: 24 }}
                >
                  <Text style={{ color: '#2563eb', textAlign: 'right', fontWeight: '500' }}>
                    Forgot Password?
                  </Text>
                </TouchableOpacity>

                <Button
                  title="Login to Your Account"
                  onPress={handleSubmit(onSubmit)}
                  loading={loading}
                />
              </>
            ) : (
              // --- 2FA CODE FORM (New) ---
              <>
                <View style={{ marginBottom: 20 }}>
                  <Text style={{ fontSize: 18, fontWeight: '600', color: '#0f172a', textAlign: 'center', marginBottom: 8 }}>
                    Two-Step Verification
                  </Text>
                  <Text style={{ color: '#64748b', textAlign: 'center' }}>
                    Enter the code sent to your device.
                  </Text>
                </View>

                <Controller
                  control={control}
                  name="code"
                  rules={{ required: "Code is required" }}
                  render={({ field: { onChange, onBlur, value } }) => (
                    <Input
                      label="Verification Code"
                      placeholder="123456"
                      keyboardType="number-pad"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      error={errors.code?.message}
                    />
                  )}
                />

                <Button
                  title="Verify & Login"
                  onPress={handleSubmit(onVerifyTwoFactor)}
                  loading={loading}
                />
                
                <TouchableOpacity 
                  onPress={() => setPendingTwoFactor(false)}
                  style={{ marginTop: 20 }}
                >
                  <Text style={{ color: '#64748b', textAlign: 'center' }}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          {/* Social & Sign Up (Only show on main login) */}
          {!pendingTwoFactor && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 24 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: '#e2e8f0' }} />
                <Text style={{ paddingHorizontal: 16, color: '#94a3b8', fontWeight: '500' }}>OR</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: '#e2e8f0' }} />
              </View>

              <View style={{ marginBottom: 32 }}>
                <SocialButton
                  provider="google"
                  onPress={() => handleSocialSignIn("oauth_google")}
                  loading={socialLoading}
                />
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'center', marginBottom: 40 }}>
                <Text style={{ color: '#64748b' }}>New Driver? </Text>
                <TouchableOpacity onPress={onSignUp}>
                  <Text style={{ color: '#2563eb', fontWeight: 'bold' }}>Create Account</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}