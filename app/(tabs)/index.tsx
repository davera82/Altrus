import React, { useState, useMemo, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  FlatList,
  Pressable,
  ScrollView,
  Platform,
  useColorScheme,
  ActivityIndicator,
  RefreshControl,
  Image,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { getRiskFromRent, getRiskColor, formatRent, getRentColor, formatTac, formatVolatilidad, formatSrri, getSrriColor, formatPatrimonio, formatAntiguedad, type FondoAgrupado } from "@/lib/fondos-data";
import { useFondos } from "@/lib/fondos-context";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import FIFundsListView from "@/components/FIFundSection";
import { useAuth } from "@/contexts/AuthContext";
import { UpgradePrompt } from "@/components/UpgradePrompt";

const ALL_CATS = ["Todas", "Libre Inversión", "Capitalización", "Deuda < 90 días", "Deuda > 365 días", "Deuda < 365 días", "Estructurados", "Mixto", "Inv. Calificados"];


const SearchBarWithSuggestions = React.memo(function SearchBarWithSuggestions({
  fondos,
  isDark,
  onSearchChange,
}: {
  fondos: FondoAgrupado[];
  isDark: boolean;
  onSearchChange: (text: string) => void;
}) {
  const [input, setInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suggestions = useMemo(() => {
    if (!input || input.length < 1) return [];
    const q = input.toLowerCase();
    return fondos
      .filter((f) => f.nombre.toLowerCase().includes(q) || f.agf.toLowerCase().includes(q))
      .slice(0, 8);
  }, [fondos, input]);

  const handleChange = useCallback((text: string) => {
    setInput(text);
    setShowSuggestions(text.length > 0);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      onSearchChange(text);
    }, 300);
  }, [onSearchChange]);

  const handleClear = useCallback(() => {
    setInput("");
    setShowSuggestions(false);
    onSearchChange("");
    if (timerRef.current) clearTimeout(timerRef.current);
  }, [onSearchChange]);

  const handleSelect = useCallback((fondo: FondoAgrupado) => {
    setShowSuggestions(false);
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(`/fondo/${fondo.foRun}`);
  }, []);

  const colors = isDark ? Colors.dark : Colors.light;

  return (
    <View>
      <View style={[styles.searchBar, { backgroundColor: isDark ? Colors.navyLight : "#F0F0EF" }]}>
        <Feather name="search" size={18} color={isDark ? "#94A3B8" : "#9CA3AF"} />
        <TextInput
          style={[styles.searchInput, { color: isDark ? "#F1F5F9" : "#1A1A2E", fontFamily: "Inter_400Regular" }]}
          placeholder="Buscar fondo o AGF..."
          placeholderTextColor={isDark ? "#64748B" : "#9CA3AF"}
          value={input}
          onChangeText={handleChange}
          autoCorrect={false}
          autoCapitalize="none"
          testID="search-input"
          onFocus={() => { if (input.length > 0) setShowSuggestions(true); }}
          onBlur={() => { setTimeout(() => setShowSuggestions(false), 200); }}
        />
        {input.length > 0 && (
          <Pressable onPress={handleClear} accessibilityLabel="Limpiar búsqueda" accessibilityRole="button">
            <Feather name="x" size={18} color="#64748B" />
          </Pressable>
        )}
      </View>

      {showSuggestions && suggestions.length > 0 && (
        <View style={[styles.suggestionsContainer, { backgroundColor: isDark ? "#1A2D4A" : "#FFFFFF" }]}>
          {suggestions.map((fondo, idx) => (
            <Pressable
              key={fondo.foRun}
              onPress={() => handleSelect(fondo)}
              accessibilityLabel={`Ver fondo ${fondo.nombre}, ${fondo.agf}`}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.suggestionItem,
                {
                  backgroundColor: pressed
                    ? isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)"
                    : "transparent",
                  borderBottomColor: idx < suggestions.length - 1
                    ? isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)"
                    : "transparent",
                },
              ]}
            >
              <View style={styles.suggestionInfo}>
                <Text
                  style={[styles.suggestionName, { color: isDark ? "#F1F5F9" : "#1E293B", fontFamily: "Inter_600SemiBold" }]}
                  numberOfLines={1}
                >
                  {fondo.nombre}
                </Text>
                <Text style={[styles.suggestionMeta, { color: isDark ? "#94A3B8" : "#64748B", fontFamily: "Inter_400Regular" }]}>
                  {fondo.agf} · {fondo.moneda} · {fondo.categoria}
                </Text>
              </View>
              <Text
                style={[
                  styles.suggestionRent,
                  { color: getRentColor(fondo.bestRent1a, isDark), fontFamily: "Inter_700Bold" },
                ]}
              >
                {formatRent(fondo.bestRent1a)}
              </Text>
            </Pressable>
          ))}
          {suggestions.length === 8 && (
            <View style={styles.suggestionMore}>
              <Text style={[styles.suggestionMoreText, { color: isDark ? "#64748B" : "#94A3B8", fontFamily: "Inter_400Regular" }]}>
                Escribe mas para refinar resultados...
              </Text>
            </View>
          )}
        </View>
      )}

      {showSuggestions && input.length > 0 && suggestions.length === 0 && (
        <View style={[styles.suggestionsContainer, { backgroundColor: isDark ? "#1A2D4A" : "#FFFFFF" }]}>
          <View style={styles.suggestionEmpty}>
            <Feather name="search" size={16} color={isDark ? "#64748B" : "#94A3B8"} />
            <Text style={[styles.suggestionEmptyText, { color: isDark ? "#64748B" : "#94A3B8", fontFamily: "Inter_400Regular" }]}>
              Sin resultados para "{input}"
            </Text>
          </View>
        </View>
      )}
    </View>
  );
});

function FondoCard({ fondo, isDark }: { fondo: FondoAgrupado; isDark: boolean }) {
  const colors = isDark ? Colors.dark : Colors.light;
  const riesgo = getRiskFromRent(fondo);

  const handlePress = () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: "/fondo/[id]", params: { id: String(fondo.foRun) } });
  };

  const seriesNames = fondo.series.map((s) => s.serie).join(", ");

  return (
    <Pressable
      onPress={handlePress}
      testID={`fondo-card-${fondo.foRun}`}
      accessibilityLabel={`Fondo ${fondo.nombre}, ${fondo.agf}, ${fondo.categoria}`}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.fondoCard,
        {
          backgroundColor: colors.card,
          borderColor: colors.cardBorder,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      <View style={styles.fondoCardTop}>
        <View style={styles.fondoCardInfo}>
          <Text
            style={[styles.fondoNombre, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}
            numberOfLines={1}
          >
            {fondo.nombre}
          </Text>
          <Text style={[styles.fondoAgf, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
            {fondo.agf}
          </Text>
        </View>
      </View>
      <View style={styles.fondoCardBottom}>
        <View style={styles.fondoTag}>
          <Text style={[styles.fondoTagText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
            {fondo.categoria}
          </Text>
        </View>
        <View
          style={[
            styles.riskBadge,
            { backgroundColor: getRiskColor(riesgo, isDark) + "20" },
          ]}
        >
          <Text
            style={[
              styles.riskText,
              {
                color: getRiskColor(riesgo, isDark),
                fontFamily: "Inter_500Medium",
              },
            ]}
          >
            {fondo.bestSrri !== null ? `SRRI ${fondo.bestSrri}/7` : riesgo}
          </Text>
        </View>
        {fondo.volatilityRange && (
          <View style={styles.volBadge}>
            <Text style={[styles.volBadgeText, { color: getSrriColor(fondo.bestSrri, isDark), fontFamily: "Inter_500Medium" }]}>
              Vol {formatVolatilidad(fondo.volatilityRange.max)}
            </Text>
          </View>
        )}
        {fondo.tacRange && (
          <View style={styles.tacBadge}>
            <Text style={[styles.tacBadgeText, { color: isDark ? "#FBBF24" : "#D97706", fontFamily: "Inter_500Medium" }]}>
              TAC {fondo.tacRange.min === fondo.tacRange.max
                ? formatTac(fondo.tacRange.min)
                : `${formatTac(fondo.tacRange.min)}-${formatTac(fondo.tacRange.max)}`}
            </Text>
          </View>
        )}
        <View style={[styles.monedaBadge, { backgroundColor: fondo.moneda === "USD" ? "rgba(59, 130, 246, 0.1)" : "rgba(148, 163, 184, 0.08)" }]}>
          <Text style={[styles.monedaBadgeText, { color: fondo.moneda === "USD" ? (isDark ? "#60A5FA" : "#2563EB") : colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
            {fondo.moneda}
          </Text>
        </View>
        {fondo.patrimonio !== null && (
          <View style={[styles.patrimonioBadge, { backgroundColor: isDark ? "rgba(96, 165, 250, 0.1)" : "rgba(59, 130, 246, 0.06)" }]}>
            <Ionicons name="wallet-outline" size={10} color={isDark ? "#60A5FA" : "#3B82F6"} />
            <Text style={[styles.patrimonioBadgeText, { color: isDark ? "#60A5FA" : "#3B82F6", fontFamily: "Inter_500Medium" }]}>
              {formatPatrimonio(fondo.patrimonio, fondo.moneda)}
            </Text>
          </View>
        )}
        {fondo.antiguedadAnos !== null && (
          <View style={[styles.monedaBadge, { backgroundColor: "rgba(148, 163, 184, 0.08)" }]}>
            <Text style={[styles.monedaBadgeText, { color: colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
              {formatAntiguedad(fondo.antiguedadAnos)}
            </Text>
          </View>
        )}
        <View style={styles.seriesBadge}>
          <Feather name="layers" size={11} color={colors.textTertiary} />
          <Text style={[styles.seriesText, { color: colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
            {fondo.seriesCount} {fondo.seriesCount === 1 ? "serie" : "series"}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function TopPerformerCard({
  fondo,
  rank,
  isDark,
}: {
  fondo: FondoAgrupado;
  rank: number;
  isDark: boolean;
}) {
  const colors = isDark ? Colors.dark : Colors.light;

  const handlePress = () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: "/fondo/[id]", params: { id: String(fondo.foRun) } });
  };

  return (
    <Pressable
      onPress={handlePress}
      accessibilityLabel={`Top ${rank}, ${fondo.nombre}, rentabilidad ${formatRent(fondo.bestRent1a)}`}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.topCard,
        {
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <LinearGradient
        colors={
          isDark
            ? ["#0F1E2A", "#0A1628"]
            : ["#EDF3F5", "#F0F5F5"]
        }
        style={[styles.topCardGradient, { borderColor: isDark ? "#1B3040" : "#C8D5D8" }]}
      >
        <View style={styles.topRankContainer}>
          <Text style={[styles.topRank, { color: Colors.petrol, fontFamily: "Inter_700Bold" }]}>
            #{rank}
          </Text>
        </View>
        <Text
          style={[styles.topNombre, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}
          numberOfLines={2}
        >
          {fondo.nombre}
        </Text>
        <Text style={[styles.topAgf, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
          {fondo.agf}
        </Text>
        <Text style={[styles.topRent, { color: colors.positive, fontFamily: "Inter_700Bold" }]}>
          {formatRent(fondo.bestRent1a)}
        </Text>
      </LinearGradient>
    </Pressable>
  );
}

type DashboardTab = "mutuos" | "inversion";

function DashboardToggle({ tab, onTabChange, isDark }: { tab: DashboardTab; onTabChange: (t: DashboardTab) => void; isDark: boolean }) {
  const colors = isDark ? Colors.dark : Colors.light;
  return (
    <View style={[styles.toggleContainer, { backgroundColor: colors.background }]}>
      <View style={[styles.toggleBar, { backgroundColor: isDark ? "#1A2942" : "#E2E8F0" }]}>
        <Pressable
          testID="tab-mutuos"
          accessibilityLabel="Fondos Mutuos"
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === "mutuos" }}
          onPress={() => {
            if (Platform.OS !== "web") Haptics.selectionAsync();
            onTabChange("mutuos");
          }}
          style={[
            styles.toggleBtn,
            tab === "mutuos" && [styles.toggleBtnActive, { backgroundColor: Colors.petrol }],
          ]}
        >
          <Ionicons name="bar-chart" size={15} color={tab === "mutuos" ? "#FFFFFF" : colors.textTertiary} />
          <Text style={[styles.toggleText, { color: tab === "mutuos" ? "#FFFFFF" : colors.textSecondary, fontFamily: tab === "mutuos" ? "Inter_600SemiBold" : "Inter_500Medium" }]}>
            Fondos Mutuos
          </Text>
        </Pressable>
        <Pressable
          testID="tab-inversion"
          accessibilityLabel="Fondos de Inversión"
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === "inversion" }}
          onPress={() => {
            if (Platform.OS !== "web") Haptics.selectionAsync();
            onTabChange("inversion");
          }}
          style={[
            styles.toggleBtn,
            tab === "inversion" && [styles.toggleBtnActive, { backgroundColor: Colors.petrol }],
          ]}
        >
          <Ionicons name="business" size={15} color={tab === "inversion" ? "#FFFFFF" : colors.textTertiary} />
          <Text style={[styles.toggleText, { color: tab === "inversion" ? "#FFFFFF" : colors.textSecondary, fontFamily: tab === "inversion" ? "Inter_600SemiBold" : "Inter_500Medium" }]}>
            Fondos de Inversión
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function DashboardScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const tier = user?.subscriptionTier ?? "basico";
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>("mutuos");
  const [search, setSearch] = useState("");

  const handleSearchChange = useCallback((text: string) => {
    setSearch(text);
  }, []);

  const [selectedAgf, setSelectedAgf] = useState("Todos");
  const [selectedCategoria, setSelectedCategoria] = useState("Todas");
  const [selectedCatAafm, setSelectedCatAafm] = useState("Todas");
  const [selectedMoneda, setSelectedMoneda] = useState("Todas");
  const [selectedSrri, setSelectedSrri] = useState("Todos");
  const [selectedPerformance, setSelectedPerformance] = useState("Todos");

  const { fondosAgrupados, agfs, monedas, fechaCierre, fechaStats, totalFondosUnicos, totalAGFs, isLoading, isError, refetch } = useFondos();

  const { data: fiData } = useQuery<{ funds: any[]; total: number }>({
    queryKey: ["/api/fi-funds"],
    staleTime: 1000 * 60 * 15,
    refetchOnWindowFocus: false,
  });
  const totalFI = fiData?.total || fiData?.funds?.length || 0;
  const totalFIAGFs = useMemo(() => {
    if (!fiData?.funds) return 0;
    const set = new Set<string>();
    for (const f of fiData.funds) { if (f.administradora) set.add(f.administradora); }
    return set.size;
  }, [fiData?.funds]);
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refetch(); } finally { setRefreshing(false); }
  }, [refetch]);

  const agfChips = useMemo(() => ["Todos", ...agfs], [agfs]);
  const monedaChips = useMemo(() => ["Todas", ...monedas.filter((m) => m === "CLP" || m === "USD")], [monedas]);
  const catAafmChips = useMemo(() => {
    const base = selectedCategoria !== "Todas"
      ? fondosAgrupados.filter((f) => f.categoria === selectedCategoria)
      : fondosAgrupados;
    const set = new Set<string>();
    for (const f of base) {
      if (f.categoriaDetalle) set.add(f.categoriaDetalle);
    }
    return ["Todas", ...Array.from(set).sort()];
  }, [fondosAgrupados, selectedCategoria]);

  const topPerformers = useMemo(() => {
    let base = fondosAgrupados;
    if (selectedMoneda !== "Todas") base = base.filter((f) => f.moneda === selectedMoneda);
    return [...base]
      .filter((f) => f.bestRent1a !== null && f.bestRent1a > 0)
      .sort((a, b) => (b.bestRent1a ?? 0) - (a.bestRent1a ?? 0))
      .slice(0, 5);
  }, [fondosAgrupados, selectedMoneda]);

  const filteredFondos = useMemo(() => {
    let result = fondosAgrupados;
    if (selectedMoneda !== "Todas") {
      result = result.filter((f) => f.moneda === selectedMoneda);
    }
    if (selectedAgf !== "Todos") {
      result = result.filter((f) => f.agf === selectedAgf);
    }
    if (selectedCategoria !== "Todas") {
      result = result.filter((f) => f.categoria === selectedCategoria);
    }
    if (selectedCatAafm !== "Todas") {
      result = result.filter((f) => f.categoriaDetalle === selectedCatAafm);
    }
    if (selectedSrri !== "Todos") {
      result = result.filter((f) => {
        if (selectedSrri === "sin") return f.bestSrri === null;
        if (f.bestSrri === null) return false;
        if (selectedSrri === "1-2") return f.bestSrri >= 1 && f.bestSrri <= 2;
        if (selectedSrri === "3") return f.bestSrri === 3;
        if (selectedSrri === "4") return f.bestSrri === 4;
        if (selectedSrri === "5") return f.bestSrri === 5;
        if (selectedSrri === "6-7") return f.bestSrri >= 6 && f.bestSrri <= 7;
        return true;
      });
    }
    if (selectedPerformance !== "Todos") {
      result = result.filter((f) => {
        if (selectedPerformance === "sin") return f.bestPerformanceRating === null;
        if (f.bestPerformanceRating === null) return false;
        const r = Math.round(f.bestPerformanceRating);
        return r === Number(selectedPerformance);
      });
    }
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (f) =>
          f.nombre.toLowerCase().includes(q) ||
          f.agf.toLowerCase().includes(q) ||
          f.categoriaDetalle.toLowerCase().includes(q)
      );
    }
    const fundNameOnly = (f: typeof result[0]) =>
      f.nombre.startsWith(f.agf) ? f.nombre.slice(f.agf.length).trim() : f.nombre;
    return result.sort((a, b) => fundNameOnly(a).localeCompare(fundNameOnly(b), "es"));
  }, [fondosAgrupados, selectedAgf, selectedCategoria, selectedCatAafm, selectedMoneda, selectedSrri, selectedPerformance, search]);

  const webTopPadding = Platform.OS === "web" ? 67 : 0;

  const headerTextColor = "#FFFFFF";
  const headerSubColor = "#94A3B8";
  const headerAccentColor = Colors.petrolLight;
  const profileBtnBg = isDark ? "rgba(255,255,255,0.12)" : "rgba(27,58,75,0.08)";

  const renderHeaderContent = () => (
    <>
      <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
      <View style={styles.headerStatsRow}>
        <View style={styles.headerStats}>
          <View style={styles.headerStat}>
            <Text style={[styles.headerStatValue, { color: headerAccentColor, fontFamily: "Inter_700Bold" }]}>
              {totalFondosUnicos}
            </Text>
            <Text style={[styles.headerStatLabel, { color: headerSubColor, fontFamily: "Inter_400Regular" }]}>Fondos</Text>
          </View>
          <View style={styles.headerStat}>
            <Text style={[styles.headerStatValue, { color: headerAccentColor, fontFamily: "Inter_700Bold" }]}>
              {totalAGFs}
            </Text>
            <Text style={[styles.headerStatLabel, { color: headerSubColor, fontFamily: "Inter_400Regular" }]}>AGFs</Text>
          </View>
        </View>
        <Pressable
          onPress={() => router.push("/profile")}
          style={styles.profileBtn}
          accessibilityRole="button"
          accessibilityLabel="Mi cuenta"
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          testID="profile-button"
        >
          <Ionicons name="person-circle-outline" size={26} color={headerTextColor} />
        </Pressable>
      </View>

      {fechaCierre ? (
        <Text style={[styles.headerDateText, { color: headerSubColor, fontFamily: "Inter_400Regular" }]}>
          Rentabilidades al {fechaCierre}
        </Text>
      ) : null}

      <SearchBarWithSuggestions
        fondos={fondosAgrupados}
        isDark={isDark}
        onSearchChange={handleSearchChange}
      />
    </>
  );

  const renderHeader = () => (
    <View>
      {isDark ? (
        <LinearGradient
          colors={[Colors.navy, Colors.deepBlue]}
          style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}
        >
          {renderHeaderContent()}
        </LinearGradient>
      ) : (
        <View
          style={[styles.header, { paddingTop: insets.top + webTopPadding + 16, backgroundColor: Colors.petrol }]}
        >
          {renderHeaderContent()}
        </View>
      )}

      <DashboardToggle tab={dashboardTab} onTabChange={setDashboardTab} isDark={isDark} />

      <View style={[styles.filtersSection, { backgroundColor: colors.background }]}>
        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
            Administradora
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {agfChips.map((agf) => (
              <Pressable
                key={agf}
                onPress={() => {
                  if (Platform.OS !== "web") Haptics.selectionAsync();
                  setSelectedAgf(agf);
                }}
                accessibilityLabel={`Administradora ${agf}`}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedAgf === agf }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selectedAgf === agf ? colors.chipBgActive : colors.chipBg,
                    borderColor: selectedAgf === agf ? Colors.petrol : colors.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: selectedAgf === agf ? colors.chipTextActive : colors.chipText,
                      fontFamily: selectedAgf === agf ? "Inter_600SemiBold" : "Inter_500Medium",
                    },
                  ]}
                >
                  {agf}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
            Tipo de Fondo
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {ALL_CATS.map((cat) => (
              <Pressable
                key={cat}
                onPress={() => {
                  if (Platform.OS !== "web") Haptics.selectionAsync();
                  setSelectedCategoria(cat);
                  setSelectedCatAafm("Todas");
                }}
                accessibilityLabel={`Tipo de fondo ${cat}`}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedCategoria === cat }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selectedCategoria === cat ? colors.chipBgActive : colors.chipBg,
                    borderColor: selectedCategoria === cat ? Colors.petrol : colors.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: selectedCategoria === cat ? colors.chipTextActive : colors.chipText,
                      fontFamily: selectedCategoria === cat ? "Inter_600SemiBold" : "Inter_500Medium",
                    },
                  ]}
                >
                  {cat}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
            Cat. AAFM
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {catAafmChips.map((cat) => (
              <Pressable
                key={cat}
                onPress={() => {
                  if (Platform.OS !== "web") Haptics.selectionAsync();
                  setSelectedCatAafm(cat);
                }}
                accessibilityLabel={`Categoría AAFM ${cat}`}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedCatAafm === cat }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selectedCatAafm === cat ? colors.chipBgActive : colors.chipBg,
                    borderColor: selectedCatAafm === cat ? Colors.petrol : colors.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: selectedCatAafm === cat ? colors.chipTextActive : colors.chipText,
                      fontFamily: selectedCatAafm === cat ? "Inter_600SemiBold" : "Inter_500Medium",
                    },
                  ]}
                >
                  {cat}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
            Moneda
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {monedaChips.map((m) => (
              <Pressable
                key={m}
                onPress={() => {
                  if (Platform.OS !== "web") Haptics.selectionAsync();
                  setSelectedMoneda(m);
                }}
                accessibilityLabel={`Moneda ${m}`}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedMoneda === m }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selectedMoneda === m ? colors.chipBgActive : colors.chipBg,
                    borderColor: selectedMoneda === m ? Colors.petrol : colors.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: selectedMoneda === m ? colors.chipTextActive : colors.chipText,
                      fontFamily: selectedMoneda === m ? "Inter_600SemiBold" : "Inter_500Medium",
                    },
                  ]}
                >
                  {m === "Todas" ? "Todas las Monedas" : m === "CLP" ? "CLP (Peso)" : m === "USD" ? "USD (Dolar)" : m}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
            Riesgo (SRRI)
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {["Todos", "1-2", "3", "4", "5", "6-7", "sin"].map((s) => {
              const label = s === "Todos" ? "Todos" : s === "1-2" ? "Bajo (1-2)" : s === "3" ? "Medio (3)" : s === "4" ? "Medio-Alto (4)" : s === "5" ? "Alto (5)" : s === "6-7" ? "Muy Alto (6-7)" : "Sin SRRI";
              return (
                <Pressable
                  key={s}
                  onPress={() => {
                    if (Platform.OS !== "web") Haptics.selectionAsync();
                    setSelectedSrri(s);
                  }}
                  accessibilityLabel={`Riesgo ${label}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selectedSrri === s }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selectedSrri === s ? colors.chipBgActive : colors.chipBg,
                      borderColor: selectedSrri === s ? Colors.petrol : colors.cardBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: selectedSrri === s ? colors.chipTextActive : colors.chipText,
                        fontFamily: selectedSrri === s ? "Inter_600SemiBold" : "Inter_500Medium",
                      },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
            Performance (Estrellas)
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {["Todos", "5", "4", "3", "2", "1", "sin"].map((s) => {
              const label = s === "Todos" ? "Todos" : s === "sin" ? "Sin clasificación" : `${"★".repeat(Number(s))}${"☆".repeat(5 - Number(s))}`;
              return (
                <Pressable
                  key={s}
                  onPress={() => {
                    if (Platform.OS !== "web") Haptics.selectionAsync();
                    setSelectedPerformance(s);
                  }}
                  accessibilityLabel={`Performance ${s === "Todos" ? "Todos" : s + " estrellas"}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selectedPerformance === s }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selectedPerformance === s ? colors.chipBgActive : colors.chipBg,
                      borderColor: selectedPerformance === s ? Colors.petrol : colors.cardBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: selectedPerformance === s ? colors.chipTextActive : colors.chipText,
                        fontFamily: selectedPerformance === s ? "Inter_600SemiBold" : "Inter_500Medium",
                      },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>

      {search === "" && selectedAgf === "Todos" && selectedCategoria === "Todas" && selectedCatAafm === "Todas" && selectedSrri === "Todos" && selectedPerformance === "Todos" && topPerformers.length > 0 && (
        <View style={[styles.topSection, { backgroundColor: colors.background }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="trophy" size={20} color={Colors.petrol} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Top Rentabilidad 1 Ano
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topRow}>
            {topPerformers.map((fondo, i) => (
              <TopPerformerCard key={fondo.foRun} fondo={fondo} rank={i + 1} isDark={isDark} />
            ))}
          </ScrollView>
        </View>
      )}

      <View style={[styles.listHeader, { backgroundColor: colors.background }]}>
        <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
          {search || selectedAgf !== "Todos" || selectedCategoria !== "Todas" || selectedCatAafm !== "Todas" || selectedSrri !== "Todos" || selectedPerformance !== "Todos"
            ? `${filteredFondos.length} fondos encontrados`
            : `Todos los Fondos (${fondosAgrupados.length})`}
        </Text>
      </View>
    </View>
  );

  const renderFIHeaderWithSearch = useCallback((searchBar: React.ReactElement) => {
    const fiHeaderInner = (
      <>
        <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
        <View style={styles.headerStatsRow}>
          <View style={styles.headerStats}>
            <View style={styles.headerStat}>
              <Text style={[styles.headerStatValue, { color: Colors.petrolLight, fontFamily: "Inter_700Bold" }]}>
                {totalFI}
              </Text>
              <Text style={[styles.headerStatLabel, { color: "#94A3B8", fontFamily: "Inter_400Regular" }]}>FI</Text>
            </View>
            <View style={styles.headerStat}>
              <Text style={[styles.headerStatValue, { color: Colors.petrolLight, fontFamily: "Inter_700Bold" }]}>
                {totalFIAGFs}
              </Text>
              <Text style={[styles.headerStatLabel, { color: "#94A3B8", fontFamily: "Inter_400Regular" }]}>AGFs</Text>
            </View>
          </View>
          <Pressable
            onPress={() => router.push("/profile")}
            style={styles.profileBtn}
            accessibilityRole="button"
            accessibilityLabel="Mi cuenta"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            testID="profile-button"
          >
            <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
          </Pressable>
        </View>
        {searchBar}
      </>
    );
    return (
      <View>
        {isDark ? (
          <LinearGradient colors={[Colors.navy, Colors.deepBlue]} style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}>
            {fiHeaderInner}
          </LinearGradient>
        ) : (
          <View style={[styles.header, { paddingTop: insets.top + webTopPadding + 16, backgroundColor: Colors.petrol }]}>
            {fiHeaderInner}
          </View>
        )}
        <DashboardToggle tab={dashboardTab} onTabChange={setDashboardTab} isDark={isDark} />
      </View>
    );
  }, [isDark, insets.top, webTopPadding, totalFI, totalFIAGFs, dashboardTab]);

  if (dashboardTab === "inversion") {
    if (tier === "basico") {
      return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <View>
            {isDark ? (
              <LinearGradient colors={[Colors.navy, Colors.deepBlue]} style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}>
                <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
              </LinearGradient>
            ) : (
              <View style={[styles.header, { paddingTop: insets.top + webTopPadding + 16, backgroundColor: Colors.petrol }]}>
                <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
              </View>
            )}
            <DashboardToggle tab={dashboardTab} onTabChange={setDashboardTab} isDark={isDark} />
          </View>
          <UpgradePrompt
            feature="Fondos de Inversión"
            description="Suscríbase a Pro para acceder a datos completos de fondos de inversión"
          />
        </View>
      );
    }
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <FIFundsListView isDark={isDark} renderHeaderWithSearch={renderFIHeaderWithSearch} />
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {isDark ? (
          <LinearGradient
            colors={[Colors.navy, Colors.deepBlue]}
            style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}
          >
            <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
            <Text style={[styles.headerSubtitle, { fontFamily: "Inter_400Regular" }]}>
              Cargando datos AAFM...
            </Text>
          </LinearGradient>
        ) : (
          <View
            style={[styles.header, { paddingTop: insets.top + webTopPadding + 16, backgroundColor: Colors.petrol }]}
          >
            <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
            <Text style={[styles.headerSubtitle, { color: "#94A3B8", fontFamily: "Inter_400Regular" }]}>
              Cargando datos AAFM...
            </Text>
          </View>
        )}
        <DashboardToggle tab={dashboardTab} onTabChange={setDashboardTab} isDark={isDark} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.petrol} />
          <Text style={[styles.loadingText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
            Descargando datos de fondos mutuos
          </Text>
          <Text style={[styles.loadingSubtext, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
            Esto puede tomar unos segundos...
          </Text>
        </View>
      </View>
    );
  }

  if (isError) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.loadingContainer}>
          <Feather name="alert-circle" size={48} color={colors.negative} />
          <Text style={[styles.loadingText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
            Error al cargar datos
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={filteredFondos}
        keyExtractor={(item) => String(item.foRun)}
        renderItem={({ item }) => <FondoCard fondo={item} isDark={isDark} />}
        ListHeaderComponent={renderHeader()}
        ListFooterComponent={<DisclaimerBanner compact />}
        contentContainerStyle={[styles.listContent, { paddingBottom: Platform.OS === "web" ? 34 + 84 : insets.bottom + 100 }]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={15}
        maxToRenderPerBatch={20}
        windowSize={10}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.petrol} colors={[Colors.petrol]} />}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Feather name="search" size={48} color={colors.textTertiary} />
            <Text style={[styles.emptyText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
              No se encontraron fondos
            </Text>
            <Text style={[styles.emptySubtext, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
              Intenta con otro filtro o busqueda
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingBottom: 20, paddingHorizontal: 20 },
  headerTitle: { fontSize: 26, color: "#FFFFFF", letterSpacing: -0.5 },
  headerLogo: { height: 125, width: 380, alignSelf: "center" as const, marginBottom: 4 },
  headerStatsRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  profileBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center", alignItems: "center" },
  headerSubtitle: { fontSize: 13, color: "#94A3B8", marginTop: 2 },
  headerStats: { flexDirection: "row", gap: 16 },
  headerStat: { alignItems: "center" },
  headerStatValue: { fontSize: 20, color: Colors.petrolLight },

  headerStatLabel: { fontSize: 11, color: "#94A3B8", marginTop: 2 },
  headerDateText: { fontSize: 11, textAlign: "center" as const, marginBottom: 8, opacity: 0.7 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 12,
    gap: 10,
  },
  searchInput: { flex: 1, fontSize: 15, height: 44 },
  filtersSection: { paddingTop: 16, gap: 14 },
  filterGroup: { gap: 8 },
  filterLabel: { fontSize: 12, paddingHorizontal: 20 },
  filterRow: { paddingHorizontal: 16, gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: { fontSize: 13 },
  topSection: { paddingTop: 20 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18 },
  topRow: { paddingHorizontal: 16, gap: 12, paddingBottom: 4 },
  topCard: { width: 155 },
  topCardGradient: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    minHeight: 140,
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  topRankContainer: { marginBottom: 8 },
  topRank: { fontSize: 14 },
  topNombre: { fontSize: 14, lineHeight: 18, marginBottom: 2 },
  topAgf: { fontSize: 12, marginBottom: 8 },
  topRent: { fontSize: 20 },
  listHeader: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 },
  listContent: {},
  fondoCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  fondoCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 },
  fondoCardInfo: { flex: 1, marginRight: 12 },
  fondoNombre: { fontSize: 15, marginBottom: 2 },
  fondoAgf: { fontSize: 13 },
  fondoCardRight: { alignItems: "flex-end" },
  fondoRentabilidad: { fontSize: 18 },
  fondoPeriodo: { fontSize: 11, marginTop: 2 },
  fondoCardBottom: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  fondoTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: "rgba(59, 130, 246, 0.1)",
  },
  fondoTagText: { fontSize: 11 },
  riskBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  riskText: { fontSize: 11 },
  volBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: "rgba(148, 163, 184, 0.1)" },
  volBadgeText: { fontSize: 11 },
  tacBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: "rgba(251, 191, 36, 0.1)" },
  tacBadgeText: { fontSize: 11 },
  monedaBadge: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  monedaBadgeText: { fontSize: 10 },
  patrimonioBadge: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  patrimonioBadgeText: { fontSize: 10 },
  seriesBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
  seriesText: { fontSize: 11 },
  suggestionsContainer: {
    marginTop: 8,
    borderRadius: 12,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  suggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  suggestionInfo: { flex: 1, marginRight: 10 },
  suggestionName: { fontSize: 14 },
  suggestionMeta: { fontSize: 11, marginTop: 2 },
  suggestionRent: { fontSize: 14 },
  suggestionMore: { paddingVertical: 8, alignItems: "center" },
  suggestionMoreText: { fontSize: 11 },
  suggestionEmpty: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14 },
  suggestionEmptyText: { fontSize: 13 },
  emptyState: { alignItems: "center", justifyContent: "center", paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 16 },
  emptySubtext: { fontSize: 14 },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 40 },
  loadingText: { fontSize: 16, textAlign: "center" as const },
  loadingSubtext: { fontSize: 14, textAlign: "center" as const },
  toggleContainer: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
  toggleBar: { flexDirection: "row", borderRadius: 12, padding: 3 },
  toggleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  toggleBtnActive: {},
  toggleText: { fontSize: 13 },
});
