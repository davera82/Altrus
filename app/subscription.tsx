import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  useColorScheme,
  Platform,
  ActivityIndicator,
  Modal,
  Linking,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useSubscription } from "@/lib/revenuecat";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest, getApiUrl } from "@/lib/query-client";

const Colors = {
  navy: "#0A1628",
  deepBlue: "#0D1F3C",
  petrol: "#1B3A4B",
  petrolDark: "#0F2530",
  gold: "#F59E0B",
  card: "#111B2E",
  cardBorder: "#1E2D45",
  text: "#FFFFFF",
  textSecondary: "#94A3B8",
  accent: "#3B82F6",
};

const TIERS = [
  {
    id: "basico",
    name: "Básico",
    color: "#64748B",
    features: [
      "Lista de fondos mutuos",
      "Datos de mercado",
      "Educación financiera",
    ],
    excluded: [
      "Sin fondos de inversión",
      "Sin ranking de fondos",
      "Sin carteras de inversión",
      "Sin chat IA",
      "Sin reportes PDF",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    color: Colors.petrol,
    packageKey: "altrus_pro",
    popular: true,
    features: [
      "Todo lo del plan Básico",
      "Fondos de inversión completo",
      "Ranking de fondos mutuos y FI",
      "Comparador de fondos",
      "Chat IA (5 consultas/día)",
      "Hasta 2 carteras",
    ],
    excluded: [
      "Sin reportes PDF",
    ],
  },
  {
    id: "asesor",
    name: "Asesor",
    color: Colors.gold,
    packageKey: "altrus_asesor",
    features: [
      "Todo lo del plan Pro",
      "Hasta 50 carteras",
      "Chat IA ilimitado",
      "Reportes de cartera en PDF",
    ],
    excluded: [],
  },
];

export default function SubscriptionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme !== "light";
  const { offerings, purchase, restore, isPurchasing, isRestoring, tier: rcTier } = useSubscription();
  const { user, updateTier } = useAuth();
  const webTop = Platform.OS === "web" ? 67 : 0;
  const webBottom = Platform.OS === "web" ? 34 : 0;

  const [confirmPkg, setConfirmPkg] = useState<any>(null);
  const [confirmTierName, setConfirmTierName] = useState("");

  const currentTier = user?.subscriptionTier || "basico";

  const getPackage = (packageKey: string) => {
    const currentOffering = offerings?.current;
    if (!currentOffering) return null;
    return currentOffering.availablePackages.find(
      (p: any) => p.identifier === packageKey
    );
  };

  const getPrice = (packageKey: string) => {
    const pkg = getPackage(packageKey);
    return pkg?.product.priceString || "";
  };

  const [devPurchaseTier, setDevPurchaseTier] = useState<string | null>(null);
  const [devPurchasing, setDevPurchasing] = useState(false);

  const hasOfferings = !!offerings?.current?.availablePackages?.length;

  const handlePurchase = async (tierDef: any) => {
    if (!tierDef.packageKey) return;

    if (!hasOfferings) {
      setDevPurchaseTier(tierDef.id);
      setConfirmTierName(tierDef.name);
      setConfirmPkg({ identifier: tierDef.packageKey });
      return;
    }

    const pkg = getPackage(tierDef.packageKey);
    if (!pkg) return;
    setConfirmPkg(pkg);
    setConfirmTierName(tierDef.name);
  };

  const confirmPurchase = async () => {
    if (!confirmPkg) return;

    if (devPurchaseTier) {
      setDevPurchasing(true);
      try {
        await apiRequest("PUT", "/api/auth/subscription", { tier: devPurchaseTier });
        updateTier(devPurchaseTier as any);
        setConfirmPkg(null);
        setDevPurchaseTier(null);
        router.back();
      } catch (e: any) {
        console.warn("Dev purchase error:", e);
      } finally {
        setDevPurchasing(false);
      }
      return;
    }

    try {
      await purchase(confirmPkg);
      const newTier = confirmPkg.identifier.includes("asesor") ? "asesor" : "pro";
      try {
        await apiRequest("PUT", "/api/auth/subscription", { tier: newTier });
      } catch {}
      updateTier(newTier as any);
      setConfirmPkg(null);
      router.back();
    } catch (e: any) {
      if (!e.userCancelled) {
        console.warn("Purchase error:", e);
      }
      setConfirmPkg(null);
    }
  };

  const handleRestore = async () => {
    try {
      const info = await restore();
      const hasAsesor = info?.entitlements.active?.asesor !== undefined;
      const hasPro = info?.entitlements.active?.pro !== undefined;
      const newTier = hasAsesor ? "asesor" : hasPro ? "pro" : "basico";
      try {
        await apiRequest("PUT", "/api/auth/subscription", { tier: newTier });
      } catch {}
      updateTier(newTier as any);
    } catch (e: any) {
      console.warn("Restore error:", e);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? Colors.navy : "#F8FAFC" }]}>
      <View style={[styles.header, { paddingTop: insets.top + webTop + 16, backgroundColor: isDark ? Colors.navy : "#FFFFFF", borderBottomWidth: isDark ? 0 : 1, borderBottomColor: "#E5E5E5" }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <Ionicons name="chevron-back" size={24} color={isDark ? Colors.text : "#1E293B"} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: isDark ? Colors.text : "#1E293B" }]}>Planes</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + webBottom + 24 }]}>
        {TIERS.map((tier) => {
          const isCurrent = currentTier === tier.id;
          const price = tier.packageKey ? getPrice(tier.packageKey) : null;

          return (
            <View
              key={tier.id}
              style={[
                styles.tierCard,
                {
                  backgroundColor: isDark ? Colors.card : "#FFFFFF",
                  borderColor: isCurrent ? tier.color : isDark ? Colors.cardBorder : "#E2E8F0",
                  borderWidth: isCurrent ? 2 : 1,
                },
              ]}
            >
              <View style={styles.tierHeader}>
                <View style={[styles.tierBadge, { backgroundColor: tier.color + "20" }]}>
                  <Text style={[styles.tierBadgeText, { color: tier.color }]}>{tier.name}</Text>
                </View>
                {tier.popular ? (
                  <View style={[styles.popularBadge, { backgroundColor: Colors.petrol }]}>
                    <Text style={styles.popularText}>Popular</Text>
                  </View>
                ) : null}
                {isCurrent ? (
                  <View style={[styles.currentBadge, { backgroundColor: tier.color + "20" }]}>
                    <Ionicons name="checkmark-circle" size={14} color={tier.color} />
                    <Text style={[styles.currentText, { color: tier.color }]}>Actual</Text>
                  </View>
                ) : null}
              </View>

              {price ? (
                <Text style={[styles.price, { color: isDark ? Colors.text : "#1E293B" }]}>
                  {price}
                  <Text style={[styles.pricePeriod, { color: isDark ? Colors.textSecondary : "#64748B" }]}>/mes</Text>
                </Text>
              ) : (
                <Text style={[styles.price, { color: isDark ? Colors.text : "#1E293B" }]}>
                  $0
                  <Text style={[styles.pricePeriod, { color: isDark ? Colors.textSecondary : "#64748B" }]}> gratis</Text>
                </Text>
              )}

              <View style={styles.featuresList}>
                {tier.features.map((f, i) => (
                  <View key={i} style={styles.featureRow}>
                    <Ionicons name="checkmark-circle" size={16} color={tier.color} />
                    <Text style={[styles.featureText, { color: isDark ? Colors.textSecondary : "#475569" }]}>{f}</Text>
                  </View>
                ))}
                {tier.excluded.map((f, i) => (
                  <View key={`ex-${i}`} style={styles.featureRow}>
                    <Ionicons name="close-circle" size={16} color="#475569" />
                    <Text style={[styles.featureText, { color: "#64748B" }]}>{f}</Text>
                  </View>
                ))}
              </View>

              {tier.packageKey && !isCurrent ? (
                <Pressable
                  onPress={() => handlePurchase(tier)}
                  disabled={isPurchasing}
                  style={({ pressed }) => [
                    styles.purchaseBtn,
                    { backgroundColor: tier.color, opacity: pressed || isPurchasing ? 0.8 : 1 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Suscribirse a ${tier.name}`}
                >
                  {isPurchasing ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.purchaseBtnText}>
                      {currentTier !== "basico" ? "Cambiar a " : "Suscribirse a "}{tier.name}
                    </Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          );
        })}

        <Pressable
          onPress={handleRestore}
          disabled={isRestoring}
          style={styles.restoreBtn}
          accessibilityRole="button"
          accessibilityLabel="Restaurar compras"
        >
          {isRestoring ? (
            <ActivityIndicator color={Colors.petrol} size="small" />
          ) : (
            <Text style={[styles.restoreText, { color: Colors.petrol }]}>Restaurar Compras</Text>
          )}
        </Pressable>

        <Text style={[styles.legalText, { color: isDark ? "#475569" : "#94A3B8" }]}>
          El pago se carga a su cuenta de iTunes (Apple) o Google Play al confirmar la compra. La suscripción es mensual y se renueva automáticamente a menos que la desactive al menos 24 horas antes del fin del período actual. El cobro por renovación se realiza dentro de las 24 horas previas al término del período vigente. Puede gestionar o cancelar sus suscripciones en la configuración de su cuenta en la tienda de aplicaciones correspondiente.
        </Text>

        <View style={styles.legalLinks}>
          <Pressable onPress={() => Linking.openURL(new URL("/privacy", getApiUrl()).toString())} accessibilityRole="link" accessibilityLabel="Política de Privacidad">
            <Text style={[styles.legalLink, { color: Colors.petrol }]}>Política de Privacidad</Text>
          </Pressable>
          <Text style={[styles.legalSep, { color: isDark ? "#334155" : "#CBD5E1" }]}>|</Text>
          <Pressable onPress={() => Linking.openURL(new URL("/terms", getApiUrl()).toString())} accessibilityRole="link" accessibilityLabel="Términos de Uso">
            <Text style={[styles.legalLink, { color: Colors.petrol }]}>Términos de Uso</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal visible={!!confirmPkg} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: isDark ? Colors.card : "#FFFFFF" }]}>
            <Text style={[styles.modalTitle, { color: isDark ? Colors.text : "#1E293B" }]}>
              Confirmar Suscripción
            </Text>
            <Text style={[styles.modalDesc, { color: isDark ? Colors.textSecondary : "#64748B" }]}>
              {devPurchaseTier
                ? `¿Activar plan ${confirmTierName}? (modo sandbox — sin cargo real)`
                : `¿Desea suscribirse al plan ${confirmTierName}?`}
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setConfirmPkg(null)}
                style={[styles.modalBtn, { backgroundColor: isDark ? "#1E2D45" : "#E2E8F0" }]}
                accessibilityRole="button"
                accessibilityLabel="Cancelar"
              >
                <Text style={[styles.modalBtnText, { color: isDark ? Colors.textSecondary : "#475569" }]}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={confirmPurchase}
                disabled={devPurchasing || isPurchasing}
                style={[styles.modalBtn, { backgroundColor: Colors.petrol, opacity: devPurchasing || isPurchasing ? 0.7 : 1 }]}
                accessibilityRole="button"
                accessibilityLabel="Confirmar suscripción"
              >
                {devPurchasing || isPurchasing ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalBtnText, { color: "#FFFFFF" }]}>Confirmar</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 12 },
  backBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "center" },
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, gap: 16, paddingTop: 8 },
  tierCard: { borderRadius: 16, padding: 20, borderWidth: 1 },
  tierHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  tierBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  tierBadgeText: { fontSize: 13, fontFamily: "Inter_700Bold" },
  popularBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  popularText: { color: "#FFFFFF", fontSize: 11, fontFamily: "Inter_600SemiBold" },
  currentBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginLeft: "auto" },
  currentText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  price: { fontSize: 32, fontFamily: "Inter_700Bold", marginBottom: 16 },
  pricePeriod: { fontSize: 14, fontFamily: "Inter_400Regular" },
  featuresList: { gap: 8, marginBottom: 16 },
  featureRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  featureText: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1 },
  purchaseBtn: { height: 48, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  purchaseBtnText: { color: "#FFFFFF", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  restoreBtn: { alignItems: "center", paddingVertical: 16 },
  restoreText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  legalText: { fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 16, paddingHorizontal: 16 },
  legalLinks: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, paddingVertical: 8 },
  legalLink: { fontSize: 12, fontFamily: "Inter_500Medium", textDecorationLine: "underline" as const },
  legalSep: { fontSize: 12 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center", padding: 32 },
  modalCard: { borderRadius: 16, padding: 24, width: "100%", maxWidth: 320 },
  modalTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold", textAlign: "center", marginBottom: 8 },
  modalDesc: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", marginBottom: 24 },
  modalActions: { flexDirection: "row", gap: 12 },
  modalBtn: { flex: 1, height: 44, borderRadius: 10, justifyContent: "center", alignItems: "center" },
  modalBtnText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
