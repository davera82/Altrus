import React, { useState, useMemo, useCallback, useRef, useEffect } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Platform,
  useColorScheme,
  Modal,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { Ionicons, Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import { getRiskFromRent, getRiskColor, formatRent, getRentColor, formatTac, formatVolatilidad, formatSrri, getSrriColor, getSrriLabel, formatPatrimonio, getSharpeColor, formatAntiguedad, type FondoAgrupado } from "@/lib/fondos-data";
import { useFondos } from "@/lib/fondos-context";
import { getApiUrl } from "@/lib/query-client";
import { useAuth } from "@/contexts/AuthContext";
import { UpgradePrompt } from "@/components/UpgradePrompt";

const ALL_CATS = ["Todas", "Libre Inversión", "Capitalización", "Deuda < 90 días", "Deuda > 365 días", "Deuda < 365 días", "Estructurados", "Mixto", "Inv. Calificados"];

function CompareRow({
  label,
  values,
  isDark,
  isHighlight,
  formatter,
}: {
  label: string;
  values: (string | number | null)[];
  isDark: boolean;
  isHighlight?: boolean;
  formatter?: (v: string | number | null) => { text: string; color?: string };
}) {
  const colors = isDark ? Colors.dark : Colors.light;

  return (
    <View
      style={[
        styles.compareRow,
        {
          backgroundColor: isHighlight
            ? isDark
              ? "rgba(27, 58, 75, 0.06)"
              : "rgba(27, 58, 75, 0.04)"
            : "transparent",
          borderBottomColor: colors.separator,
        },
      ]}
    >
      <View style={styles.compareLabel}>
        <Text style={[styles.compareLabelText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
          {label}
        </Text>
      </View>
      {values.map((val, i) => {
        const formatted = formatter ? formatter(val) : { text: val !== null ? String(val) : "N/D" };
        return (
          <View key={i} style={styles.compareValue}>
            <Text
              style={[
                styles.compareValueText,
                {
                  color: formatted.color || colors.text,
                  fontFamily: "Inter_600SemiBold",
                },
              ]}
              numberOfLines={2}
            >
              {formatted.text}
            </Text>
          </View>
        );
      })}
      {values.length < 3 &&
        Array.from({ length: 3 - values.length }).map((_, i) => (
          <View key={`empty-${i}`} style={styles.compareValue}>
            <Text style={[styles.compareValueText, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
              --
            </Text>
          </View>
        ))}
    </View>
  );
}

function FilterChip({ label, isActive, onPress, isDark }: { label: string; isActive: boolean; onPress: () => void; isDark: boolean }) {
  const colors = isDark ? Colors.dark : Colors.light;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      style={[
        styles.filterChip,
        {
          backgroundColor: isActive ? colors.chipBgActive : colors.chipBg,
          borderColor: isActive ? Colors.petrol : colors.cardBorder,
        },
      ]}
    >
      <Text
        style={[
          styles.filterChipText,
          {
            color: isActive ? colors.chipTextActive : colors.chipText,
            fontFamily: isActive ? "Inter_600SemiBold" : "Inter_500Medium",
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export default function ComparadorScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const subscriptionTier = user?.subscriptionTier ?? "basico";
  const [modalVisible, setModalVisible] = useState(false);
  const [modalSearch, setModalSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [filterAgf, setFilterAgf] = useState("Todos");
  const [filterCategoria, setFilterCategoria] = useState("Todas");
  const [filterMoneda, setFilterMoneda] = useState("Todas");
  const webTopPadding = Platform.OS === "web" ? 67 : 0;

  const { fondosAgrupados, agfs, monedas, compareList, addToCompare, removeFromCompare, fechaReporte, fechaStats, refetch } = useFondos();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refetch(); } finally { setRefreshing(false); }
  }, [refetch]);

  const selected = compareList;

  const handleModalSearchChange = useCallback((text: string) => {
    setModalSearch(text);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setDebouncedSearch(text);
    }, 300);
  }, []);

  const agfChips = useMemo(() => ["Todos", ...agfs], [agfs]);
  const monedaChips = useMemo(() => ["Todas", ...monedas], [monedas]);

  const availableFondos = useMemo(
    () =>
      fondosAgrupados.filter((f) => {
        if (selected.find((s) => s.foRun === f.foRun)) return false;
        if (debouncedSearch) {
          const q = debouncedSearch.toLowerCase();
          if (!f.nombre.toLowerCase().includes(q) && !f.agf.toLowerCase().includes(q)) return false;
        }
        if (filterAgf !== "Todos" && f.agf !== filterAgf) return false;
        if (filterCategoria !== "Todas" && f.categoria !== filterCategoria) return false;
        if (filterMoneda !== "Todas" && f.moneda !== filterMoneda) return false;
        return true;
      }),
    [fondosAgrupados, selected, debouncedSearch, filterAgf, filterCategoria, filterMoneda]
  );

  const addFondo = (fondo: FondoAgrupado) => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addToCompare(fondo);
    setModalVisible(false);
    resetModalFilters();
  };

  const removeFondo = (foRun: number) => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    removeFromCompare(foRun);
  };

  const resetModalFilters = () => {
    setModalSearch("");
    setDebouncedSearch("");
    setFilterAgf("Todos");
    setFilterCategoria("Todas");
    setFilterMoneda("Todas");
    if (searchTimer.current) clearTimeout(searchTimer.current);
  };

  const closeModal = () => {
    setModalVisible(false);
    resetModalFilters();
  };

  const hasActiveFilters = filterAgf !== "Todos" || filterCategoria !== "Todas" || filterMoneda !== "Todas";

  const fetchCartera = async (foRun: number) => {
    const baseUrl = getApiUrl();
    const url = new URL(`/api/cartera/${foRun}`, baseUrl);
    const res = await fetch(url.toString());
    if (!res.ok) return null;
    return res.json();
  };

  const cartera0 = useQuery({
    queryKey: ["/api/cartera", selected[0]?.foRun],
    queryFn: () => fetchCartera(selected[0]?.foRun),
    enabled: !!selected[0],
    staleTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
  });

  const cartera1 = useQuery({
    queryKey: ["/api/cartera", selected[1]?.foRun],
    queryFn: () => fetchCartera(selected[1]?.foRun),
    enabled: !!selected[1],
    staleTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
  });

  const cartera2 = useQuery({
    queryKey: ["/api/cartera", selected[2]?.foRun],
    queryFn: () => fetchCartera(selected[2]?.foRun),
    enabled: !!selected[2],
    staleTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
  });

  const carteraResults = [cartera0.data ?? null, cartera1.data ?? null, cartera2.data ?? null].slice(0, selected.length);
  const carteraLoading = [cartera0, cartera1, cartera2].slice(0, selected.length).some(q => q.isLoading);

  const rentFormatter = (v: string | number | null) => {
    if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
    const num = Number(v);
    return {
      text: `${num >= 0 ? "+" : ""}${num.toFixed(2).replace(".", ",")}%`,
      color: num >= 0 ? colors.positive : colors.negative,
    };
  };

  const riskFormatter = (v: string | number | null) => ({
    text: String(v ?? "N/D"),
    color: getRiskColor(String(v), isDark),
  });

  const srriFormatter = (v: string | number | null) => {
    if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
    const num = Number(v);
    return { text: `${num}/7`, color: getSrriColor(num, isDark) };
  };

  const volFormatter = (v: string | number | null) => {
    if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
    return { text: `${Number(v).toFixed(2).replace(".", ",")}%`, color: getSrriColor(null, isDark) };
  };

  const rarFormatter = (v: string | number | null) => {
    if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
    const num = Number(v);
    return {
      text: num.toFixed(2).replace(".", ","),
      color: num >= 0 ? colors.positive : colors.negative,
    };
  };

  if (subscriptionTier === "basico") {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {isDark ? (
          <LinearGradient
            colors={[Colors.navy, Colors.deepBlue]}
            style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}
          >
            <View style={styles.headerBrandRow}>
              <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
              <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
                <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
              </Pressable>
            </View>
            <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold", color: "#FFFFFF" }]}>Comparador</Text>
            <Text style={[styles.headerSubtitle, { fontFamily: "Inter_400Regular", color: "#94A3B8" }]}>
              Selecciona hasta 3 fondos
            </Text>
          </LinearGradient>
        ) : (
          <View style={[styles.header, { paddingTop: insets.top + webTopPadding + 16, backgroundColor: Colors.petrol }]}>
            <View style={styles.headerBrandRow}>
              <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
              <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
                <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
              </Pressable>
            </View>
            <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold", color: "#FFFFFF" }]}>Comparador</Text>
            <Text style={[styles.headerSubtitle, { fontFamily: "Inter_400Regular", color: "#94A3B8" }]}>
              Selecciona hasta 3 fondos
            </Text>
          </View>
        )}
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <UpgradePrompt
            feature="Comparador de Fondos"
            description="Suscríbase a Pro para comparar fondos mutuos lado a lado"
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {isDark ? (
        <LinearGradient
          colors={[Colors.navy, Colors.deepBlue]}
          style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}
        >
          <View style={styles.headerBrandRow}>
            <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
            <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
              <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
            </Pressable>
          </View>
          <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold", color: "#FFFFFF" }]}>Comparador</Text>
          <Text style={[styles.headerSubtitle, { fontFamily: "Inter_400Regular", color: "#94A3B8" }]}>
            Selecciona hasta 3 fondos
          </Text>
        </LinearGradient>
      ) : (
        <View style={[styles.header, { paddingTop: insets.top + webTopPadding + 16, backgroundColor: Colors.petrol }]}>
          <View style={styles.headerBrandRow}>
            <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
            <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
              <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
            </Pressable>
          </View>
          <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold", color: "#FFFFFF" }]}>Comparador</Text>
          <Text style={[styles.headerSubtitle, { fontFamily: "Inter_400Regular", color: "#94A3B8" }]}>
            Selecciona hasta 3 fondos
          </Text>
        </View>
      )}

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Platform.OS === "web" ? 34 + 84 : insets.bottom + 84 }]}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={selected.length >= 2 ? [1] : []}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.petrol} colors={[Colors.petrol]} />}
      >
        <View style={styles.selectionArea}>
          {[0, 1, 2].map((idx) => {
            const fondo = selected[idx];
            return (
              <Pressable
                key={idx}
                testID={`slot-${idx}`}
                onPress={() => {
                  if (fondo) {
                    removeFondo(fondo.foRun);
                  } else if (selected.length < 3) {
                    setModalVisible(true);
                  }
                }}
                accessibilityLabel={fondo ? `Fondo ${fondo.nombre}, toca para remover` : `Espacio ${idx + 1}, agregar fondo`}
                accessibilityRole="button"
                style={[
                  styles.slotCard,
                  {
                    backgroundColor: fondo ? colors.card : isDark ? Colors.navyLight : "#F1F5F9",
                    borderColor: fondo ? Colors.petrol : colors.cardBorder,
                    borderStyle: fondo ? "solid" as const : "dashed" as const,
                  },
                ]}
              >
                {fondo ? (
                  <>
                    <View style={styles.slotHeader}>
                      <Text
                        style={[styles.slotNombre, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}
                        numberOfLines={1}
                      >
                        {fondo.nombre}
                      </Text>
                      <Pressable onPress={() => removeFondo(fondo.foRun)} hitSlop={8} accessibilityLabel={`Remover ${fondo.nombre}`} accessibilityRole="button">
                        <Feather name="x-circle" size={18} color={colors.textTertiary} />
                      </Pressable>
                    </View>
                    <Text style={[styles.slotAgf, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
                      {fondo.agf} | {fondo.seriesCount} series
                    </Text>
                  </>
                ) : (
                  <View style={styles.slotEmpty}>
                    <Ionicons name="add-circle-outline" size={28} color={colors.textTertiary} />
                    <Text style={[styles.slotEmptyText, { color: colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
                      Agregar fondo
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        {selected.length >= 2 && (
          <View style={[styles.stickyHeader, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.tableHeader}>
              <View style={styles.compareLabel}>
                <Text style={[styles.tableHeaderText, { color: colors.textTertiary, fontFamily: "Inter_600SemiBold" }]}>
                  Metrica
                </Text>
              </View>
              {selected.map((f) => (
                <View key={f.foRun} style={styles.compareValue}>
                  <Text
                    style={[styles.tableHeaderText, { color: Colors.petrol, fontFamily: "Inter_600SemiBold" }]}
                    numberOfLines={2}
                  >
                    {f.nombre}
                  </Text>
                </View>
              ))}
              {selected.length < 3 &&
                Array.from({ length: 3 - selected.length }).map((_, i) => (
                  <View key={`empty-h-${i}`} style={styles.compareValue} />
                ))}
            </View>
          </View>
        )}

        {selected.length >= 2 && (
          <ScrollView horizontal={selected.length >= 3} showsHorizontalScrollIndicator={selected.length >= 3} style={selected.length >= 3 ? { marginHorizontal: 16 } : undefined} contentContainerStyle={selected.length >= 3 ? { minWidth: 420 } : undefined}>
          <View style={[styles.tableContainer, { backgroundColor: colors.card, borderColor: colors.cardBorder }, selected.length >= 3 && { marginHorizontal: 0 }]}>
            <View style={[styles.sectionDivider, { backgroundColor: isDark ? "rgba(27,58,75,0.08)" : "rgba(27,58,75,0.05)" }]}>
              <Ionicons name="information-circle-outline" size={14} color={Colors.petrol} />
              <Text style={[styles.sectionDividerText, { color: Colors.petrol, fontFamily: "Inter_700Bold" }]}>Caracteristicas del Fondo</Text>
            </View>
            <CompareRow label="AGF" values={selected.map((f) => f.agf)} isDark={isDark} />
            <CompareRow label="Moneda" values={selected.map((f) => f.moneda)} isDark={isDark} />
            <CompareRow label="Categoria" values={selected.map((f) => f.categoriaDetalle)} isDark={isDark} />
            <CompareRow label="Antigüedad" values={selected.map((f) => formatAntiguedad(f.antiguedadAnos))} isDark={isDark} />
            {selected.some((f) => f.tipoFondo) && (
              <CompareRow label="Tipo Legal" values={selected.map((f) => f.tipoFondo || "N/D")} isDark={isDark} />
            )}
            <CompareRow label="Series" values={selected.map((f) => `${f.seriesCount}`)} isDark={isDark} />
            <CompareRow label="Benchmark" values={selected.map((f) => f.benchmark)} isDark={isDark} />
            <CompareRow
              label="Patrimonio"
              values={selected.map((f) => f.patrimonio)}
              isDark={isDark}
              formatter={(v) => {
                if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
                return { text: formatPatrimonio(Number(v)), color: isDark ? "#60A5FA" : "#3B82F6" };
              }}
            />
            <CompareRow
              label="TAC (min)"
              values={selected.map((f) => {
                const tacs = f.series.map((s) => s.tac).filter((t): t is number => t !== null);
                return tacs.length > 0 ? Math.min(...tacs) : null;
              })}
              isDark={isDark}
              formatter={(v) => {
                if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
                return { text: formatTac(Number(v)), color: isDark ? "#FBBF24" : "#D97706" };
              }}
            />
            <CompareRow
              label="TAC (max)"
              values={selected.map((f) => {
                const tacs = f.series.map((s) => s.tac).filter((t): t is number => t !== null);
                return tacs.length > 0 ? Math.max(...tacs) : null;
              })}
              isDark={isDark}
              formatter={(v) => {
                if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
                return { text: formatTac(Number(v)), color: isDark ? "#FBBF24" : "#D97706" };
              }}
            />

            <View style={[styles.sectionDivider, { backgroundColor: isDark ? "rgba(27,58,75,0.08)" : "rgba(27,58,75,0.05)" }]}>
              <Ionicons name="shield-checkmark-outline" size={14} color={Colors.petrol} />
              <Text style={[styles.sectionDividerText, { color: Colors.petrol, fontFamily: "Inter_700Bold" }]}>Metricas de Riesgo</Text>
            </View>
            <CompareRow
              label="SRRI"
              values={selected.map((f) => f.bestSrri)}
              isDark={isDark}
              formatter={srriFormatter}
            />
            <CompareRow
              label="Riesgo"
              values={selected.map((f) => getRiskFromRent(f))}
              isDark={isDark}
              formatter={riskFormatter}
            />
            <CompareRow
              label="Volatilidad"
              values={selected.map((f) => {
                const vols = f.series.map((s) => s.volatilidad).filter((v): v is number => v !== null);
                return vols.length > 0 ? Math.max(...vols) : null;
              })}
              isDark={isDark}
              formatter={volFormatter}
            />
            <CompareRow
              label="RAR"
              values={selected.map((f) => {
                const rars = f.series.map((s) => s.indRarPond).filter((r): r is number => r !== null);
                return rars.length > 0 ? Math.max(...rars) : null;
              })}
              isDark={isDark}
              formatter={rarFormatter}
            />
            <CompareRow
              label="Sharpe"
              values={selected.map((f) => f.consistencia.sharpe)}
              isDark={isDark}
              formatter={(v) => {
                if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
                return { text: Number(v).toFixed(2).replace(".", ","), color: getSharpeColor(Number(v), isDark) };
              }}
            />

            <View style={[styles.sectionDivider, { backgroundColor: isDark ? "rgba(27,58,75,0.08)" : "rgba(27,58,75,0.05)" }]}>
              <Ionicons name="trending-up-outline" size={14} color={Colors.petrol} />
              <Text style={[styles.sectionDividerText, { color: Colors.petrol, fontFamily: "Inter_700Bold" }]}>Rentabilidad</Text>
            </View>
            <CompareRow label="MTD" values={selected.map((f) => f.bestRentMtd)} isDark={isDark} formatter={rentFormatter} />
            <CompareRow label="3 Meses" values={selected.map((f) => f.bestRent3m)} isDark={isDark} formatter={rentFormatter} />
            <CompareRow label="6 Meses" values={selected.map((f) => f.bestRent6m)} isDark={isDark} formatter={rentFormatter} />
            <CompareRow label="YTD" values={selected.map((f) => f.bestRentYtd)} isDark={isDark} isHighlight formatter={rentFormatter} />
            <CompareRow label="Mejor 1A" values={selected.map((f) => f.bestRent1a)} isDark={isDark} isHighlight formatter={rentFormatter} />
            <CompareRow label="Mejor 3A" values={selected.map((f) => f.bestRent3a)} isDark={isDark} formatter={rentFormatter} />
            <CompareRow label="Mejor 5A" values={selected.map((f) => f.bestRent5a)} isDark={isDark} formatter={rentFormatter} />
          </View>
          </ScrollView>
        )}

        {selected.length >= 2 && (
          <View style={[styles.carteraCompareContainer, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.carteraSectionHeader}>
              <Ionicons name="pie-chart" size={16} color={Colors.petrol} />
              <Text style={[styles.carteraSectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
                Composicion de Cartera
              </Text>
            </View>

            {carteraLoading ? (
              <View style={styles.carteraLoadingRow}>
                <ActivityIndicator size="small" color={Colors.petrol} />
                <Text style={[styles.carteraLoadingText, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                  Consultando CMF...
                </Text>
              </View>
            ) : carteraResults.some(c => c !== null) ? (
              <>
                <CompareRow
                  label="Renta Variable"
                  values={carteraResults.map(c => c ? `${c.pctRentaVariable}%` : "N/D")}
                  isDark={isDark}
                  formatter={(v) => ({
                    text: String(v ?? "N/D"),
                    color: v && v !== "N/D" ? (isDark ? "#60A5FA" : "#3B82F6") : colors.textTertiary,
                  })}
                />
                <CompareRow
                  label="Renta Fija"
                  values={carteraResults.map(c => c ? `${c.pctRentaFija}%` : "N/D")}
                  isDark={isDark}
                  formatter={(v) => ({
                    text: String(v ?? "N/D"),
                    color: v && v !== "N/D" ? (isDark ? "#2D6A8A" : "#0F2530") : colors.textTertiary,
                  })}
                />
                <CompareRow
                  label="Otros"
                  values={carteraResults.map(c => c ? `${c.pctOtros}%` : "N/D")}
                  isDark={isDark}
                  formatter={(v) => ({
                    text: String(v ?? "N/D"),
                    color: v && v !== "N/D" ? (isDark ? "#94A3B8" : "#64748B") : colors.textTertiary,
                  })}
                />
                {(() => {
                  const allLabels: string[] = [];
                  const seen = new Set<string>();
                  carteraResults.forEach(c => c?.tipoInstrumentoBreakdown?.forEach((s: any) => { if (!seen.has(s.label)) { seen.add(s.label); allLabels.push(s.label); } }));
                  if (allLabels.length === 0) return null;
                  return (
                    <View style={[styles.carteraSubSection, { borderTopColor: colors.separator }]}>
                      <Text style={[styles.carteraSubTitle, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
                        Tipo de Instrumento
                      </Text>
                      {allLabels.map(label => (
                        <CompareRow
                          key={`inst-${label}`}
                          label={label}
                          values={carteraResults.map(c => {
                            const slice = c?.tipoInstrumentoBreakdown?.find((s: any) => s.label === label);
                            return slice ? slice.pct : null;
                          })}
                          isDark={isDark}
                          formatter={(v) => ({
                            text: v !== null && v !== undefined ? `${v}%` : "-",
                            color: v !== null && v !== undefined ? colors.text : colors.textTertiary,
                          })}
                        />
                      ))}
                    </View>
                  );
                })()}

                {carteraResults.some(c => c?.plazoPromedioDias != null) && (
                  <View style={[styles.carteraSubSection, { borderTopColor: colors.separator }]}>
                    <Text style={[styles.carteraSubTitle, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
                      Plazo Promedio de Instrumentos de Deuda
                    </Text>
                    <CompareRow
                      label="Anos"
                      values={carteraResults.map(c => c?.plazoPromedioDias != null ? c.plazoPromedioDias : null)}
                      isDark={isDark}
                      formatter={(v) => {
                        if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
                        const years = (Number(v) / 365).toFixed(1).replace(".", ",");
                        return { text: `${years} años`, color: Colors.petrol };
                      }}
                    />
                  </View>
                )}

                {(() => {
                  const allLabels: string[] = [];
                  const seen = new Set<string>();
                  carteraResults.forEach(c => c?.monedaBreakdown?.forEach((s: any) => { if (!seen.has(s.label)) { seen.add(s.label); allLabels.push(s.label); } }));
                  if (allLabels.length === 0) return null;
                  return (
                    <View style={[styles.carteraSubSection, { borderTopColor: colors.separator }]}>
                      <Text style={[styles.carteraSubTitle, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
                        Moneda
                      </Text>
                      {allLabels.map(label => (
                        <CompareRow
                          key={`mon-${label}`}
                          label={label.length > 14 ? label.slice(0, 14) + ".." : label}
                          values={carteraResults.map(c => {
                            const slice = c?.monedaBreakdown?.find((s: any) => s.label === label);
                            return slice ? slice.pct : null;
                          })}
                          isDark={isDark}
                          formatter={(v) => ({
                            text: v !== null && v !== undefined ? `${v}%` : "-",
                            color: v !== null && v !== undefined ? (isDark ? "#60A5FA" : "#3B82F6") : colors.textTertiary,
                          })}
                        />
                      ))}
                    </View>
                  );
                })()}

                {(() => {
                  const allLabels: string[] = [];
                  const seen = new Set<string>();
                  carteraResults.forEach(c => c?.riesgoBreakdown?.forEach((s: any) => { if (!seen.has(s.label)) { seen.add(s.label); allLabels.push(s.label); } }));
                  if (allLabels.length === 0) return null;
                  return (
                    <View style={[styles.carteraSubSection, { borderTopColor: colors.separator }]}>
                      <Text style={[styles.carteraSubTitle, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
                        Clasificacion de Riesgo
                      </Text>
                      {allLabels.map(label => (
                        <CompareRow
                          key={`risk-${label}`}
                          label={label.length > 14 ? label.slice(0, 14) + ".." : label}
                          values={carteraResults.map(c => {
                            const slice = c?.riesgoBreakdown?.find((s: any) => s.label === label);
                            return slice ? slice.pct : null;
                          })}
                          isDark={isDark}
                          formatter={(v) => ({
                            text: v !== null && v !== undefined ? `${v}%` : "-",
                            color: v !== null && v !== undefined ? colors.text : colors.textTertiary,
                          })}
                        />
                      ))}
                    </View>
                  );
                })()}

                <Text style={[styles.carteraSource, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                  Fuente: CMF Chile
                </Text>
              </>
            ) : (
              <View style={styles.carteraLoadingRow}>
                <Text style={[styles.carteraLoadingText, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                  Sin datos de cartera disponibles
                </Text>
              </View>
            )}
          </View>
        )}

        {selected.length >= 2 && (
          <View style={[styles.disclaimerDates, { backgroundColor: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)", borderColor: colors.separator }]}>
            <Ionicons name="calendar-outline" size={13} color={colors.textTertiary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.disclaimerDateText, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                {`Rentabilidad y metricas de riesgo al ${fechaReporte || "N/D"}.${fechaStats ? ` Indicadores de riesgo al ${fechaStats}.` : ""}`}
              </Text>
              {carteraResults.some(c => c !== null) && (
                <Text style={[styles.disclaimerDateText, { color: colors.textTertiary, fontFamily: "Inter_400Regular", marginTop: 2 }]}>
                  {`Composicion de cartera al ${carteraResults.find(c => c !== null)?.periodo || "N/D"} (CMF Chile).`}
                </Text>
              )}
              <Text style={[styles.disclaimerDateText, { color: colors.textTertiary, fontFamily: "Inter_400Regular", marginTop: 2 }]}>
                Fuente: AAFM (rentabilidad/riesgo), CMF Chile (cartera). Rentabilidad pasada no garantiza resultados futuros.
              </Text>
            </View>
          </View>
        )}

        {selected.length < 2 && (
          <View style={styles.instructionArea}>
            <Ionicons name="git-compare" size={48} color={colors.textTertiary} />
            <Text style={[styles.instructionText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
              Selecciona al menos 2 fondos para comparar
            </Text>
          </View>
        )}

        <DisclaimerBanner compact />
      </ScrollView>

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.backgroundSecondary }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
                Seleccionar Fondo
              </Text>
              <Pressable onPress={closeModal} testID="modal-close" accessibilityLabel="Cerrar selección de fondo" accessibilityRole="button">
                <Feather name="x" size={24} color={colors.text} />
              </Pressable>
            </View>

            <View
              style={[
                styles.modalSearch,
                { backgroundColor: colors.searchBg, borderColor: colors.searchBorder },
              ]}
            >
              <Feather name="search" size={16} color={colors.textTertiary} />
              <TextInput
                style={[styles.modalSearchInput, { color: colors.text, fontFamily: "Inter_400Regular" }]}
                placeholder="Buscar fondo o AGF..."
                placeholderTextColor={colors.textTertiary}
                value={modalSearch}
                onChangeText={handleModalSearchChange}
                autoCorrect={false}
                autoCapitalize="none"
                testID="modal-search-input"
              />
              {modalSearch.length > 0 && (
                <Pressable onPress={() => { setModalSearch(""); setDebouncedSearch(""); }} accessibilityLabel="Limpiar búsqueda" accessibilityRole="button">
                  <Feather name="x" size={16} color={colors.textTertiary} />
                </Pressable>
              )}
            </View>

            <View style={styles.modalFilters}>
              <View style={styles.filterGroup}>
                <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
                  AGF
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                  {agfChips.map((agf) => (
                    <FilterChip
                      key={agf}
                      label={agf}
                      isActive={filterAgf === agf}
                      onPress={() => { if (Platform.OS !== "web") Haptics.selectionAsync(); setFilterAgf(agf); }}
                      isDark={isDark}
                    />
                  ))}
                </ScrollView>
              </View>

              <View style={styles.filterGroup}>
                <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
                  Categoria
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                  {ALL_CATS.map((cat) => (
                    <FilterChip
                      key={cat}
                      label={cat}
                      isActive={filterCategoria === cat}
                      onPress={() => { if (Platform.OS !== "web") Haptics.selectionAsync(); setFilterCategoria(cat); }}
                      isDark={isDark}
                    />
                  ))}
                </ScrollView>
              </View>

              <View style={styles.filterGroup}>
                <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
                  Moneda
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                  {monedaChips.map((m) => (
                    <FilterChip
                      key={m}
                      label={m}
                      isActive={filterMoneda === m}
                      onPress={() => { if (Platform.OS !== "web") Haptics.selectionAsync(); setFilterMoneda(m); }}
                      isDark={isDark}
                    />
                  ))}
                </ScrollView>
              </View>

              {hasActiveFilters && (
                <Pressable onPress={() => { setFilterAgf("Todos"); setFilterCategoria("Todas"); setFilterMoneda("Todas"); }} style={styles.clearFiltersBtn} accessibilityLabel="Limpiar filtros" accessibilityRole="button">
                  <Feather name="x" size={14} color={Colors.petrol} />
                  <Text style={[styles.clearFiltersText, { fontFamily: "Inter_500Medium" }]}>Limpiar filtros</Text>
                </Pressable>
              )}
            </View>

            <View style={styles.resultCountRow}>
              <Text style={[styles.resultCount, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                {availableFondos.length} fondos disponibles
              </Text>
            </View>

            <FlatList
              data={availableFondos}
              keyExtractor={(item) => String(item.foRun)}
              initialNumToRender={20}
              maxToRenderPerBatch={30}
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => addFondo(item)}
                  activeOpacity={0.6}
                  style={[
                    styles.modalItem,
                    { borderBottomColor: colors.separator },
                  ]}
                  testID={`modal-fund-${item.foRun}`}
                  accessibilityLabel={`Seleccionar ${item.nombre}, ${item.agf}`}
                  accessibilityRole="button"
                >
                  <View pointerEvents="none" style={{ flex: 1 }}>
                    <Text style={[styles.modalItemName, { color: colors.text, fontFamily: "Inter_600SemiBold" }]} numberOfLines={1}>
                      {item.nombre}
                    </Text>
                    <Text style={[styles.modalItemAgf, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]} numberOfLines={1}>
                      {item.agf} · {item.moneda} · {item.categoria} · {item.seriesCount} series
                    </Text>
                  </View>
                  <Text
                    pointerEvents="none"
                    style={[
                      styles.modalItemRent,
                      {
                        color: getRentColor(item.bestRent1a, isDark),
                        fontFamily: "Inter_700Bold",
                      },
                    ]}
                  >
                    {formatRent(item.bestRent1a)}
                  </Text>
                </TouchableOpacity>
              )}
              showsVerticalScrollIndicator={false}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  headerBrandRow: { alignItems: "center", marginBottom: 12, position: "relative" as const },
  headerLogo: { height: 125, width: 380, alignSelf: "center" as const },
  profileBtnAbsolute: { position: "absolute" as const, right: 0, top: 40, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center", alignItems: "center" },
  headerTitle: { fontSize: 26, color: "#FFFFFF", letterSpacing: -0.5 },
  headerSubtitle: { fontSize: 14, color: "#94A3B8", marginTop: 4 },
  scrollContent: { paddingTop: 16 },
  selectionArea: { flexDirection: "row", paddingHorizontal: 16, gap: 10, marginBottom: 20 },
  slotCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 12,
    minHeight: 80,
    justifyContent: "center",
  },
  slotHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  slotNombre: { fontSize: 13, flex: 1, marginRight: 4 },
  slotAgf: { fontSize: 11, marginTop: 4 },
  slotEmpty: { alignItems: "center", gap: 6 },
  slotEmptyText: { fontSize: 12, textAlign: "center" as const },
  stickyHeader: {
    marginHorizontal: 16,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: 1,
    zIndex: 10,
  },
  tableContainer: { marginHorizontal: 16, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, borderWidth: 1, borderTopWidth: 0, overflow: "hidden" },
  sectionDivider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  sectionDividerText: {
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  tableHeader: {
    flexDirection: "row",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.1)",
  },
  tableHeaderText: { fontSize: 11, textAlign: "center" as const, lineHeight: 15 },
  compareRow: { flexDirection: "row", paddingVertical: 12, paddingHorizontal: 12, borderBottomWidth: 1 },
  compareLabel: { width: 80, justifyContent: "center", flexShrink: 0 },
  compareLabelText: { fontSize: 12 },
  compareValue: { flex: 1, justifyContent: "center", alignItems: "center" },
  compareValueText: { fontSize: 12, textAlign: "center" as const },
  instructionArea: { alignItems: "center", paddingTop: 60, gap: 16 },
  instructionText: { fontSize: 15, textAlign: "center" as const, paddingHorizontal: 40 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalContent: { height: "85%", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8 },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#94A3B8",
    alignSelf: "center",
    marginBottom: 8,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  modalTitle: { fontSize: 20 },
  modalSearch: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 20,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
    marginBottom: 8,
  },
  modalSearchInput: { flex: 1, fontSize: 14, height: 40 },
  modalFilters: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  filterGroup: { marginBottom: 8 },
  filterLabel: { fontSize: 11, marginBottom: 6, textTransform: "uppercase" as const, letterSpacing: 0.5 },
  filterRow: { gap: 6, paddingRight: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 12 },
  clearFiltersBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    marginTop: 4,
  },
  clearFiltersText: { fontSize: 12, color: Colors.petrol },
  resultCountRow: {
    paddingHorizontal: 20,
    paddingVertical: 6,
  },
  resultCount: { fontSize: 12 },
  modalItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalItemName: { fontSize: 14 },
  modalItemAgf: { fontSize: 12, marginTop: 2 },
  modalItemRent: { fontSize: 15, marginLeft: 8 },
  carteraCompareContainer: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  carteraSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  carteraSectionTitle: {
    fontSize: 15,
  },
  carteraLoadingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 20,
  },
  carteraLoadingText: {
    fontSize: 12,
  },
  carteraBreakdownSection: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  carteraBreakdownTitle: {
    fontSize: 12,
    marginBottom: 8,
  },
  carteraSubSection: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  carteraSubTitle: {
    fontSize: 12,
    marginBottom: 6,
  },
  disclaimerDates: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
  },
  disclaimerDateText: {
    fontSize: 10,
    lineHeight: 14,
  },
  carteraSource: {
    fontSize: 10,
    textAlign: "center",
    paddingVertical: 10,
  },
});
