import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { queryClient } from "@/lib/query-client";
import { FondosProvider } from "@/lib/fondos-context";
import { ChatFAB } from "@/components/ChatOverlay";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { SubscriptionProvider, initializeRevenueCat } from "@/lib/revenuecat";
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";

SplashScreen.preventAutoHideAsync();

try {
  initializeRevenueCat();
} catch (e) {
  console.warn("RevenueCat init error:", e);
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    const inAuth = segments[0] === "auth";
    if (!isAuthenticated && !inAuth) {
      router.replace("/auth/login");
    } else if (isAuthenticated && inAuth) {
      router.replace("/");
    }
  }, [isAuthenticated, isLoading, segments]);

  return <>{children}</>;
}

function RootLayoutNav() {
  return (
    <AuthGate>
      <Stack screenOptions={{ headerBackTitle: "Back" }}>
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="fondo/[id]" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="cartera/[id]" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="fi-fondo/[rut]" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="legal" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="subscription" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="profile" options={{ headerShown: false, presentation: "card" }} />
      </Stack>
      <ChatFAB />
    </AuthGate>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SubscriptionProvider>
            <FondosProvider>
              <GestureHandlerRootView style={{ flex: 1 }}>
                <KeyboardProvider>
                  <RootLayoutNav />
                </KeyboardProvider>
              </GestureHandlerRootView>
            </FondosProvider>
          </SubscriptionProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
