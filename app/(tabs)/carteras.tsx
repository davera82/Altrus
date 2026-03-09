import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Platform,
  useColorScheme,
  Alert,
  RefreshControl,
  Image,
  Pressable,
} from "react-native";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Colors from "@/constants/colors";
import { apiRequest } from "@/lib/query-client";
import CalendarPicker from "@/components/CalendarPicker";
import { useAuth } from "@/contexts/AuthContext";
import { UpgradePrompt } from "@/components/UpgradePrompt";

interface PortfolioSummary {
  id: string;
  name: string;
  description: string | null;
  holdingsCount: number;
  createdAt: string;
  inceptionDate: string | null;
}

function formatCurrency(val: number): string {
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(0)}K`;
  return `$${val.toFixed(0)}`;
}

export default function CarterasScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isWeb = Platform.OS === "web";
  const { user } = useAuth();
  const tier = user?.subscriptionTier ?? "basico";

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newCurrency, setNewCurrency] = useState<"CLP" | "USD">("CLP");

  const { data: portfolios, isLoading, refetch } = useQuery<PortfolioSummary[]>({
    queryKey: ["/api/portfolios"],
    staleTime: 1000 * 30,
  });
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refetch(); } finally { setRefreshing(false); }
  }, [refetch]);

  const createMutation = useMutation({
    mutationFn: async (body: { name: string; description: string; inceptionDate: string | null; currency: string }) => {
      const res = await apiRequest("POST", "/api/portfolios", body);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios"] });
      setShowCreate(false);
      setNewName("");
      setNewDesc("");
      setNewDate("");
      setNewCurrency("CLP");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/portfolios/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios"] });
    },
  });

  const handleDelete = useCallback((id: string, name: string) => {
    if (Platform.OS === "web") {
      if (confirm(`¿Eliminar cartera "${name}"?`)) {
        deleteMutation.mutate(id);
      }
    } else {
      Alert.alert("Eliminar Cartera", `¿Eliminar "${name}"?`, [
        { text: "Cancelar", style: "cancel" },
        { text: "Eliminar", style: "destructive", onPress: () => deleteMutation.mutate(id) },
      ]);
    }
  }, [deleteMutation]);

  const renderPortfolio = ({ item }: { item: PortfolioSummary }) => (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
      onPress={() => router.push({ pathname: `/cartera/${item.id}`, params: { name: item.name } })}
      activeOpacity={0.7}
      accessibilityLabel={`Cartera ${item.name}, ${item.holdingsCount} fondos`}
      accessibilityRole="button"
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardIcon}>
          <Ionicons name="briefcase" size={22} color={Colors.petrol} />
        </View>
        <View style={styles.cardTitleWrap}>
          <Text style={[styles.cardName, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
          {item.description ? (
            <Text style={[styles.cardDesc, { color: colors.textSecondary }]} numberOfLines={1}>{item.description}</Text>
          ) : null}
        </View>
        <TouchableOpacity onPress={() => handleDelete(item.id, item.name)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel={`Eliminar cartera ${item.name}`} accessibilityRole="button">
          <Ionicons name="trash-outline" size={18} color={colors.textTertiary} />
        </TouchableOpacity>
      </View>
      <View style={[styles.cardStats, { borderTopColor: colors.separator }]}>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Fondos</Text>
          <Text style={[styles.statValue, { color: colors.text }]}>{item.holdingsCount}</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.separator }]} />
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Creada</Text>
          <Text style={[styles.statValue, { color: colors.text }]}>
            {new Date(typeof item.createdAt === "string" && item.createdAt.length === 10 ? item.createdAt + "T12:00:00" : item.createdAt).toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" })}
          </Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.separator }]} />
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Inicio</Text>
          <Text style={[styles.statValue, { color: colors.text }]}>
            {item.inceptionDate
              ? new Date(item.inceptionDate + "T12:00:00").toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" })
              : "—"}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  const EmptyState = () => (
    <View style={styles.emptyWrap}>
      <Ionicons name="briefcase-outline" size={48} color={colors.textTertiary} />
      <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>Sin carteras</Text>
      <Text style={[styles.emptyDesc, { color: colors.textTertiary }]}>
        Cree una cartera para agrupar fondos y comparar su rendimiento consolidado.
      </Text>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {isDark ? (
        <LinearGradient
          colors={[Colors.navy, Colors.deepBlue]}
          style={[styles.header, { paddingTop: isWeb ? 67 + 16 : insets.top + 16 }]}
        >
          <View style={styles.headerBrandRow}>
            <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
            <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
              <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
            </Pressable>
          </View>
          <View style={styles.headerRow}>
            <View>
              <Text style={[styles.headerTitle, { color: "#FFFFFF" }]}>Mis Carteras</Text>
              <Text style={[styles.headerSub, { color: "#94A3B8" }]}>
                {portfolios?.length ?? 0} cartera{(portfolios?.length ?? 0) !== 1 ? "s" : ""}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.headerAddBtn, tier === "basico" ? { opacity: 0.5 } : undefined]}
              onPress={() => {
                if (tier === "basico") return;
                if (tier === "pro" && (portfolios?.length ?? 0) >= 2) {
                  if (Platform.OS === "web") {
                    alert("Límite alcanzado: El plan Pro permite hasta 2 carteras. Actualice a Asesor para carteras ilimitadas.");
                  } else {
                    Alert.alert(
                      "Límite de Carteras",
                      "El plan Pro permite hasta 2 carteras. Actualice a Asesor para crear carteras ilimitadas.",
                      [
                        { text: "Cancelar", style: "cancel" },
                        { text: "Ver Planes", onPress: () => router.push("/subscription") },
                      ]
                    );
                  }
                  return;
                }
                setShowCreate(true);
              }}
              activeOpacity={0.7}
              testID="create-portfolio-btn"
              accessibilityLabel="Crear nueva cartera"
              accessibilityRole="button"
            >
              <Ionicons name="add" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </LinearGradient>
      ) : (
        <View style={[styles.header, { paddingTop: isWeb ? 67 + 16 : insets.top + 16, backgroundColor: Colors.petrol }]}>
          <View style={styles.headerBrandRow}>
            <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
            <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
              <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
            </Pressable>
          </View>
          <View style={styles.headerRow}>
            <View>
              <Text style={[styles.headerTitle, { color: "#FFFFFF" }]}>Mis Carteras</Text>
              <Text style={[styles.headerSub, { color: "#94A3B8" }]}>
                {portfolios?.length ?? 0} cartera{(portfolios?.length ?? 0) !== 1 ? "s" : ""}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.headerAddBtn, tier === "basico" ? { opacity: 0.5 } : undefined]}
              onPress={() => {
                if (tier === "basico") return;
                if (tier === "pro" && (portfolios?.length ?? 0) >= 2) {
                  if (Platform.OS === "web") {
                    alert("Límite alcanzado: El plan Pro permite hasta 2 carteras. Actualice a Asesor para carteras ilimitadas.");
                  } else {
                    Alert.alert(
                      "Límite de Carteras",
                      "El plan Pro permite hasta 2 carteras. Actualice a Asesor para crear carteras ilimitadas.",
                      [
                        { text: "Cancelar", style: "cancel" },
                        { text: "Ver Planes", onPress: () => router.push("/subscription") },
                      ]
                    );
                  }
                  return;
                }
                setShowCreate(true);
              }}
              activeOpacity={0.7}
              testID="create-portfolio-btn"
              accessibilityLabel="Crear nueva cartera"
              accessibilityRole="button"
            >
              <Ionicons name="add" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {tier === "basico" ? (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <UpgradePrompt
            feature="Carteras de Inversión"
            description="Suscríbase a Pro para crear y gestionar sus carteras de inversión"
          />
        </View>
      ) : isLoading ? (
        <ActivityIndicator size="large" color={Colors.petrol} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={portfolios ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderPortfolio}
          contentContainerStyle={[styles.list, { paddingBottom: isWeb ? 34 + 84 : insets.bottom + 84 }]}
          ListEmptyComponent={EmptyState}
          scrollEnabled={!!(portfolios && portfolios.length > 0)}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.petrol} colors={[Colors.petrol]} />}
        />
      )}

      <Modal visible={showCreate} transparent animationType="fade" onRequestClose={() => setShowCreate(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Nueva Cartera</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.searchBg, borderColor: colors.searchBorder, color: colors.text }]}
              placeholder="Nombre de la cartera"
              placeholderTextColor={colors.textTertiary}
              value={newName}
              onChangeText={setNewName}
              autoFocus
            />
            <TextInput
              style={[styles.input, { backgroundColor: colors.searchBg, borderColor: colors.searchBorder, color: colors.text }]}
              placeholder="Descripción (opcional)"
              placeholderTextColor={colors.textTertiary}
              value={newDesc}
              onChangeText={setNewDesc}
              multiline
            />
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Fecha de Creación</Text>
            <CalendarPicker
              value={newDate}
              onChange={setNewDate}
              placeholder="Seleccionar fecha"
              maxDate={(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; })()}
            />
            <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 12 }]}>Moneda de Valoración</Text>
            <View style={styles.currencyRow}>
              <TouchableOpacity
                style={[styles.currencyOption, { backgroundColor: newCurrency === "CLP" ? Colors.petrol : colors.searchBg, borderColor: newCurrency === "CLP" ? Colors.petrol : colors.searchBorder }]}
                onPress={() => setNewCurrency("CLP")}
                accessibilityLabel="Moneda CLP Pesos"
                accessibilityRole="button"
                accessibilityState={{ selected: newCurrency === "CLP" }}
              >
                <Text style={[styles.currencyOptionText, { color: newCurrency === "CLP" ? "#FFF" : colors.text }]}>CLP (Pesos)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.currencyOption, { backgroundColor: newCurrency === "USD" ? Colors.petrol : colors.searchBg, borderColor: newCurrency === "USD" ? Colors.petrol : colors.searchBorder }]}
                onPress={() => setNewCurrency("USD")}
                accessibilityLabel="Moneda USD Dólares"
                accessibilityRole="button"
                accessibilityState={{ selected: newCurrency === "USD" }}
              >
                <Text style={[styles.currencyOptionText, { color: newCurrency === "USD" ? "#FFF" : colors.text }]}>USD (Dólares)</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.searchBg }]}
                onPress={() => { setShowCreate(false); setNewName(""); setNewDesc(""); }}
                accessibilityLabel="Cancelar creación de cartera"
                accessibilityRole="button"
              >
                <Text style={[styles.modalBtnText, { color: colors.textSecondary }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: Colors.petrol, opacity: newName.trim() ? 1 : 0.5 }]}
                onPress={() => newName.trim() && createMutation.mutate({ name: newName.trim(), description: newDesc.trim(), inceptionDate: newDate || null, currency: newCurrency })}
                disabled={!newName.trim() || createMutation.isPending}
                accessibilityLabel="Crear cartera"
                accessibilityRole="button"
              >
                {createMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={[styles.modalBtnText, { color: "#FFF" }]}>Crear</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 16 },
  headerBrandRow: { alignItems: "center", marginBottom: 12, position: "relative" as const },
  headerLogo: { height: 125, width: 380, alignSelf: "center" as const },
  profileBtnAbsolute: { position: "absolute" as const, right: 0, top: 40, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center", alignItems: "center" },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerAddBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: Colors.petrol,
    alignItems: "center", justifyContent: "center",
    boxShadow: "0px 2px 8px rgba(27, 58, 75, 0.35)",
  },
  headerTitle: { fontSize: 28, fontFamily: "Inter_700Bold", color: "#FFFFFF" },
  headerSub: { fontSize: 14, fontFamily: "Inter_400Regular", color: "#94A3B8", marginTop: 2 },
  list: { padding: 16, gap: 12 },
  card: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  cardHeader: { flexDirection: "row", alignItems: "center", padding: 16, gap: 12 },
  cardIcon: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: "rgba(27, 58, 75, 0.12)",
    alignItems: "center", justifyContent: "center",
  },
  cardTitleWrap: { flex: 1 },
  cardName: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  cardDesc: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  cardStats: { flexDirection: "row", borderTopWidth: 1, paddingVertical: 12, paddingHorizontal: 16 },
  statItem: { flex: 1, alignItems: "center" },
  statLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  statValue: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginTop: 2 },
  statDivider: { width: 1, height: "80%" as any, alignSelf: "center" },
  emptyWrap: { alignItems: "center", justifyContent: "center", paddingTop: 80, paddingHorizontal: 40 },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold", marginTop: 16 },
  emptyDesc: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", marginTop: 8, lineHeight: 20 },
  modalOverlay: {
    flex: 1, backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center", alignItems: "center", padding: 20,
  },
  modalContent: {
    width: "100%", maxWidth: 400, borderRadius: 20, padding: 24, borderWidth: 1,
  },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", marginBottom: 16 },
  input: {
    borderWidth: 1, borderRadius: 12, padding: 14,
    fontSize: 15, fontFamily: "Inter_400Regular", marginBottom: 12,
  },
  modalActions: { flexDirection: "row", gap: 12, marginTop: 8 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  modalBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  fieldLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold", marginBottom: 8 },
  currencyRow: { flexDirection: "row", gap: 12, marginBottom: 12 },
  currencyOption: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: "center", borderWidth: 1 },
  currencyOptionText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
