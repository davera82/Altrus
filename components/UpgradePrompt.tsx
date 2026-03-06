import React from "react";
import { View, Text, Pressable, StyleSheet, useColorScheme } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

const Colors = {
  emerald: "#10B981",
  navy: "#0A1628",
  card: "#111B2E",
  cardBorder: "#1E2D45",
  text: "#FFFFFF",
  textSecondary: "#94A3B8",
};

interface UpgradePromptProps {
  feature: string;
  description: string;
  requiredTier?: "plus" | "pro";
  compact?: boolean;
}

export function UpgradePrompt({ feature, description, requiredTier = "plus", compact = false }: UpgradePromptProps) {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme !== "light";

  if (compact) {
    return (
      <Pressable
        onPress={() => router.push("/subscription")}
        style={[styles.compactWrap, { backgroundColor: isDark ? "rgba(16,185,129,0.08)" : "rgba(16,185,129,0.06)", borderColor: isDark ? "rgba(16,185,129,0.2)" : "rgba(16,185,129,0.15)" }]}
        accessibilityRole="button"
        accessibilityLabel={`Actualizar a ${requiredTier === "pro" ? "Pro" : "Plus"} para ${feature}`}
      >
        <Ionicons name="lock-closed" size={16} color={Colors.emerald} />
        <Text style={[styles.compactText, { color: isDark ? Colors.textSecondary : "#64748B" }]}>
          {requiredTier === "pro" ? "Pro" : "Plus"}
        </Text>
        <Ionicons name="chevron-forward" size={14} color={Colors.emerald} />
      </Pressable>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: isDark ? Colors.card : "#FFFFFF", borderColor: isDark ? Colors.cardBorder : "#E2E8F0" }]}>
      <View style={styles.iconWrap}>
        <Ionicons name="lock-closed" size={40} color={Colors.emerald} />
      </View>
      <Text style={[styles.title, { color: isDark ? Colors.text : "#1E293B" }]}>
        {feature}
      </Text>
      <Text style={[styles.desc, { color: isDark ? Colors.textSecondary : "#64748B" }]}>
        {description}
      </Text>
      <Pressable
        onPress={() => router.push("/subscription")}
        style={({ pressed }) => [styles.btn, { opacity: pressed ? 0.85 : 1 }]}
        accessibilityRole="button"
        accessibilityLabel="Ver planes de suscripción"
      >
        <Text style={styles.btnText}>Ver Planes</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    padding: 32,
    borderRadius: 16,
    borderWidth: 1,
    margin: 16,
  },
  iconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(16,185,129,0.1)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  title: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 8,
    textAlign: "center",
  },
  desc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  btn: {
    backgroundColor: Colors.emerald,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  btnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  compactWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  compactText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
});
