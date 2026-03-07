import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Tabs } from "expo-router";
import { NativeTabs, Icon, Label } from "expo-router/unstable-native-tabs";
import { Platform, StyleSheet, useColorScheme, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import Colors from "@/constants/colors";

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
      <NativeTabs.Trigger name="carteras">
        <Icon sf={{ default: "briefcase", selected: "briefcase.fill" }} md="business_center" />
        <Label>Carteras</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="mercados">
        <Icon sf={{ default: "chart.line.uptrend.xyaxis", selected: "chart.line.uptrend.xyaxis" }} md="show_chart" />
        <Label>Mercado</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="educacion">
        <Icon sf={{ default: "book", selected: "book.fill" }} md="school" />
        <Label>Aprende</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="comparador" hidden>
        <Icon sf={{ default: "arrow.left.arrow.right", selected: "arrow.left.arrow.right" }} md="compare_arrows" />
        <Label>Comparar</Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function TabIcon({ name, color, focused }: { name: React.ComponentProps<typeof Ionicons>["name"]; color: string; focused: boolean }) {
  return (
    <View style={[tabIconStyles.wrap, focused && tabIconStyles.wrapActive]}>
      <Ionicons name={name} size={focused ? 24 : 22} color={color} />
    </View>
  );
}

const tabIconStyles = StyleSheet.create({
  wrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  wrapActive: {
    backgroundColor: "rgba(26,115,232,0.12)",
  },
});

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
        tabBarShowLabel: false,
        tabBarStyle: {
          position: "absolute" as const,
          backgroundColor: isDark ? Colors.deepBlue : "#FAFAF9",
          borderTopWidth: 1,
          borderTopColor: isDark ? "#1E3050" : "#E8E5E0",
          elevation: 0,
          ...(isWeb ? { height: 84 } : {}),
        },
        tabBarBackground: () =>
          isIOS ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: isDark ? Colors.deepBlue : "#FAFAF9" },
              ]}
            />
          ) : isWeb ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: isDark ? Colors.deepBlue : "#FAFAF9" },
              ]}
            />
          ) : null,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "bar-chart" : "bar-chart-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="ranking"
        options={{
          title: "Ranking",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "trophy" : "trophy-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="carteras"
        options={{
          title: "Carteras",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "briefcase" : "briefcase-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="mercados"
        options={{
          title: "Mercado",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "trending-up" : "trending-up-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="educacion"
        options={{
          title: "Aprende",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "school" : "school-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="comparador"
        options={{
          href: null,
          title: "Comparar",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "git-compare" : "git-compare-outline"} color={color} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

export default function TabLayout() {
  if (isLiquidGlassAvailable()) {
    return <NativeTabLayout />;
  }
  return <ClassicTabLayout />;
}
