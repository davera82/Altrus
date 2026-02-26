import { Tabs } from "expo-router";
import { BlurView } from "expo-blur";
import { Platform, StyleSheet, useColorScheme, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import Colors from "@/constants/colors";

let isLiquidGlassAvailable: () => boolean = () => false;
try {
  const glassEffect = require("expo-glass-effect");
  if (glassEffect && typeof glassEffect.isLiquidGlassAvailable === "function") {
    isLiquidGlassAvailable = glassEffect.isLiquidGlassAvailable;
  }
} catch {}

let NativeTabs: any = null;
let Icon: any = null;
let Label: any = null;
try {
  const nativeTabsModule = require("expo-router/unstable-native-tabs");
  NativeTabs = nativeTabsModule.NativeTabs;
  Icon = nativeTabsModule.Icon;
  Label = nativeTabsModule.Label;
} catch {}

function NativeTabLayout() {
  return (
    <NativeTabs>
      <NativeTabs.Trigger name="index">
        <Icon sf={{ default: "chart.bar", selected: "chart.bar.fill" }} md="dashboard" />
        <Label>Dashboard</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="ranking">
        <Icon sf={{ default: "trophy", selected: "trophy.fill" }} md="emoji_events" />
        <Label>Ranking</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="comparador">
        <Icon sf={{ default: "arrow.left.arrow.right", selected: "arrow.left.arrow.right" }} md="compare_arrows" />
        <Label>Comparar</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="mercados">
        <Icon sf={{ default: "chart.line.uptrend.xyaxis", selected: "chart.line.uptrend.xyaxis" }} md="show_chart" />
        <Label>Mercados</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="carteras">
        <Icon sf={{ default: "briefcase", selected: "briefcase.fill" }} md="business_center" />
        <Label>Carteras</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="educacion">
        <Icon sf={{ default: "book", selected: "book.fill" }} md="school" />
        <Label>Aprende</Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function ClassicTabLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const isWeb = Platform.OS === "web";
  const isIOS = Platform.OS === "ios";

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.tabIconDefault,
        tabBarStyle: {
          position: "absolute" as const,
          backgroundColor: isIOS ? "transparent" : isDark ? Colors.deepBlue : "#FFFFFF",
          borderTopWidth: isWeb ? 1 : 0,
          borderTopColor: isDark ? "#1E3050" : "#E2E8F0",
          elevation: 0,
          ...(isWeb ? { height: 84 } : {}),
        },
        tabBarLabelStyle: {
          fontFamily: "Inter_500Medium",
          fontSize: 11,
        },
        tabBarBackground: () =>
          isIOS ? (
            <BlurView
              intensity={100}
              tint={isDark ? "dark" : "light"}
              style={StyleSheet.absoluteFill}
            />
          ) : isWeb ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: isDark ? Colors.deepBlue : "#FFFFFF" },
              ]}
            />
          ) : null,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="bar-chart" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="ranking"
        options={{
          title: "Ranking",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="trophy" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="comparador"
        options={{
          title: "Comparar",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="git-compare" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="mercados"
        options={{
          title: "Mercados",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="trending-up" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="carteras"
        options={{
          title: "Carteras",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="briefcase" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="educacion"
        options={{
          title: "Aprende",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="school" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

export default function TabLayout() {
  let useNative = false;
  if (NativeTabs && Icon && Label) {
    try {
      useNative = isLiquidGlassAvailable();
    } catch {}
  }
  if (useNative) {
    return <NativeTabLayout />;
  }
  return <ClassicTabLayout />;
}
