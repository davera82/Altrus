import React, { useState, useMemo, useCallback } from "react";
import {
  StyleSheet,
  Text,
  View,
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
import { useQuery } from "@tanstack/react-query";
import { Ionicons, Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import {
  getRiskColor,
  formatRent,
  getRentColor,
  formatTac,
  formatVolatilidad,
  getSrriColor,
  formatAntiguedad,
  type FondoAgrupado,
} from "@/lib/fondos-data";
import { useFondos } from "@/lib/fondos-context";
import { useAuth } from "@/contexts/AuthContext";
import { UpgradePrompt } from "@/components/UpgradePrompt";

type RankingTab = "mutuos" | "inversion";

type SortField = "rar" | "rent1a" | "rentMtd" | "rent3m" | "rent6m" | "rentYtd" | "rent3a" | "rent5a";

const SORT_OPTIONS: { key: SortField; label: string }[] = [
  { key: "rar", label: "RAR" },
  { key: "rentMtd", label: "MTD" },
  { key: "rent3m", label: "3M" },
  { key: "rent6m", label: "6M" },
  { key: "rentYtd", label: "YTD" },
  { key: "rent1a", label: "1A" },
  { key: "rent3a", label: "3A" },
  { key: "rent5a", label: "5A" },
];

type FISortField = "bestRent1aPrecio" | "bestRentMtdPrecio" | "bestRent3mPrecio" | "bestRent6mPrecio" | "bestRentYtdPrecio" | "bestRent3aPrecio" | "bestRent5aPrecio";

const FI_SORT_OPTIONS: { key: FISortField; label: string }[] = [
  { key: "bestRentMtdPrecio", label: "MTD" },
  { key: "bestRent3mPrecio", label: "3M" },
  { key: "bestRent6mPrecio", label: "6M" },
  { key: "bestRentYtdPrecio", label: "YTD" },
  { key: "bestRent1aPrecio", label: "1A" },
  { key: "bestRent3aPrecio", label: "3A" },
  { key: "bestRent5aPrecio", label: "5A" },
];

interface FIRankedFund {
  rut: string;
  name: string;
  administradora: string;
  tipo: string;
  categoriaAcafi: string;
  currency: string;
  bestRentMtd: number | null;
  bestRent3m: number | null;
  bestRent6m: number | null;
  bestRentYtd: number | null;
  bestRent1a: number | null;
  bestRent3a: number | null;
  bestRent5a: number | null;
  bestRentMtdPrecio: number | null;
  bestRent3mPrecio: number | null;
  bestRent6mPrecio: number | null;
  bestRentYtdPrecio: number | null;
  bestRent1aPrecio: number | null;
  bestRent3aPrecio: number | null;
  bestRent5aPrecio: number | null;
  nSeries: number;
}

interface FIRankingResponse {
  funds: FIRankedFund[];
  total: number;
  returnsLoaded: number;
}

const CATEGORIES = ["Todas", "Libre Inversión", "Capitalización", "Deuda < 90 días", "Deuda > 365 días", "Deuda < 365 días", "Estructurados", "Mixto", "Inv. Calificados"];

function HeaderWrap({ isDark, style, children }: { isDark: boolean; style: any; children: React.ReactNode }) {
  if (isDark) {
    return <LinearGradient colors={[Colors.navy, Colors.deepBlue]} style={style}>{children}</LinearGradient>;
  }
  return <View style={[style, { backgroundColor: Colors.petrol }]}>{children}</View>;
}

const MONEDAS = ["Todas", "CLP", "USD"];

function getSortValue(f: FondoAgrupado, field: SortField): number | null {
  switch (field) {
    case "rar": return f.bestRar;
    case "rentMtd": return f.bestRentMtd;
    case "rent3m": return f.bestRent3m;
    case "rent6m": return f.bestRent6m;
    case "rentYtd": return f.bestRentYtd;
    case "rent1a": return f.bestRent1a;
    case "rent3a": return f.bestRent3a;
    case "rent5a": return f.bestRent5a;
  }
}

function getMedalColor(rank: number): string | null {
  if (rank === 1) return "#FFD700";
  if (rank === 2) return "#C0C0C0";
  if (rank === 3) return "#CD7F32";
  return null;
}

function RankingCard({
  fondo,
  rank,
  isDark,
  sortField,
}: {
  fondo: FondoAgrupado;
  rank: number;
  isDark: boolean;
  sortField: SortField;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
  const sortVal = getSortValue(fondo, sortField);
  const medalColor = getMedalColor(rank);
  const isRar = sortField === "rar";

  const handlePress = () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: "/fondo/[id]", params: { id: String(fondo.foRun) } });
  };

  return (
    <Pressable
      onPress={handlePress}
      testID={`ranking-card-${fondo.foRun}`}
      accessibilityLabel={`Puesto ${rank}, ${fondo.nombre}, ${fondo.agf}`}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.rankCard,
        {
          backgroundColor: colors.card,
          borderColor: rank <= 3 ? (medalColor + "60") : colors.cardBorder,
          borderWidth: rank <= 3 ? 1.5 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      <View style={styles.rankLeft}>
        <View
          style={[
            styles.rankBadge,
            {
              backgroundColor: medalColor
                ? medalColor + "25"
                : isDark ? "#1E3050" : "#F1F5F9",
            },
          ]}
        >
          <Text
            style={[
              styles.rankNumber,
              {
                color: medalColor || colors.textTertiary,
                fontFamily: rank <= 3 ? "Inter_700Bold" : "Inter_600SemiBold",
              },
            ]}
          >
            {rank}
          </Text>
        </View>
      </View>

      <View style={styles.rankCenter}>
        <Text
          style={[styles.rankNombre, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}
          numberOfLines={1}
        >
          {fondo.nombre}
        </Text>
        <Text style={[styles.rankAgf, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
          {fondo.agf}
        </Text>
        <View style={styles.rankMeta}>
          <Text style={[styles.rankCat, { color: colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
            {fondo.categoriaDetalle}
          </Text>
          {fondo.bestSrri !== null && (
            <View style={[styles.rankSrriBadge, { backgroundColor: getSrriColor(fondo.bestSrri, isDark) + "20" }]}>
              <Text style={[styles.rankSrriText, { color: getSrriColor(fondo.bestSrri, isDark), fontFamily: "Inter_600SemiBold" }]}>
                SRRI {fondo.bestSrri}/7
              </Text>
            </View>
          )}
          {fondo.antiguedadAnos !== null && (
            <Text style={[styles.rankCat, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
              {formatAntiguedad(fondo.antiguedadAnos)}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.rankRight}>
        <Text
          style={[
            styles.rankValue,
            {
              color: isRar
                ? (sortVal !== null ? getRentColor(sortVal, isDark) : colors.textTertiary)
                : getRentColor(sortVal, isDark),
              fontFamily: "Inter_700Bold",
            },
          ]}
        >
          {isRar
            ? (sortVal !== null ? sortVal.toFixed(2).replace(".", ",") : "N/D")
            : formatRent(sortVal)}
        </Text>
        <Text style={[styles.rankValueLabel, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
          {SORT_OPTIONS.find((o) => o.key === sortField)?.label}
        </Text>
        {!isRar && fondo.bestRar !== null && (
          <Text style={[styles.rankRarSub, { color: getRentColor(fondo.bestRar, isDark), fontFamily: "Inter_500Medium" }]}>
            RAR {fondo.bestRar.toFixed(2).replace(".", ",")}
          </Text>
        )}
        {isRar && fondo.bestRent1a !== null && (
          <Text style={[styles.rankRarSub, { color: getRentColor(fondo.bestRent1a, isDark), fontFamily: "Inter_500Medium" }]}>
            1A {formatRent(fondo.bestRent1a)}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

function shortenAdmin(name: string): string {
  if (!name) return "Sin info";
  const upper = name.toUpperCase();
  const knownShort: Record<string, string> = {
    BANCHILE: "Banchile", "BCI ASSET": "BCI Asset", "BICE INVERSIONES": "BICE",
    "BTG PACTUAL": "BTG Pactual", CREDICORP: "Credicorp", SECURITY: "Security",
    FYNSA: "Fynsa", LARRAIN: "LarrainVial", LARRAINVIAL: "LarrainVial",
    MONEDA: "Moneda", AMERIS: "Ameris", FALCOM: "Falcom", HMC: "HMC",
    PENTA: "Penta", TOESCA: "Toesca", COMPASS: "Compass", SARTOR: "Sartor",
    SURA: "SURA", ITAU: "Itaú", SCOTIA: "Scotiabank", SANTANDER: "Santander",
  };
  for (const [key, short] of Object.entries(knownShort)) {
    if (upper.includes(key)) return short;
  }
  const words = name.split(" ").filter(Boolean);
  if (words.length >= 2) return words.slice(0, 2).join(" ");
  return name;
}

const FIRankingCard = React.memo(function FIRankingCard({
  fund, rank, isDark, sortField,
}: {
  fund: FIRankedFund; rank: number; isDark: boolean; sortField: FISortField;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
  const sortVal = fund[sortField] as number | null;
  const medalColor = getMedalColor(rank);

  const handlePress = () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: "/fi-fondo/[rut]", params: { rut: fund.rut } });
  };

  return (
    <Pressable
      onPress={handlePress}
      testID={`fi-ranking-card-${fund.rut}`}
      accessibilityLabel={`Puesto ${rank}, ${fund.name}, ${shortenAdmin(fund.administradora)}`}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.rankCard,
        {
          backgroundColor: colors.card,
          borderColor: rank <= 3 ? (medalColor + "60") : colors.cardBorder,
          borderWidth: rank <= 3 ? 1.5 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      <View style={styles.rankLeft}>
        <View
          style={[
            styles.rankBadge,
            {
              backgroundColor: medalColor
                ? medalColor + "25"
                : isDark ? "#1E3050" : "#F1F5F9",
            },
          ]}
        >
          <Text
            style={[
              styles.rankNumber,
              {
                color: medalColor || colors.textTertiary,
                fontFamily: rank <= 3 ? "Inter_700Bold" : "Inter_600SemiBold",
              },
            ]}
          >
            {rank}
          </Text>
        </View>
      </View>

      <View style={styles.rankCenter}>
        <Text
          style={[styles.rankNombre, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}
          numberOfLines={1}
        >
          {fund.name}
        </Text>
        <Text style={[styles.rankAgf, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
          {shortenAdmin(fund.administradora)}
        </Text>
        <View style={styles.rankMeta}>
          {fund.categoriaAcafi ? (
            <Text style={[styles.rankCat, { color: "#A855F7", fontFamily: "Inter_500Medium" }]}>
              {fund.categoriaAcafi}
            </Text>
          ) : null}
          <Text style={[styles.rankCat, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
            {fund.currency}
          </Text>
        </View>
      </View>

      <View style={styles.rankRight}>
        <Text
          style={[
            styles.rankValue,
            {
              color: getRentColor(sortVal, isDark),
              fontFamily: "Inter_700Bold",
            },
          ]}
        >
          {formatRent(sortVal)}
        </Text>
        <Text style={[styles.rankValueLabel, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
          {FI_SORT_OPTIONS.find((o) => o.key === sortField)?.label}
        </Text>
        {sortField !== "bestRent1a" && fund.bestRent1a !== null && (
          <Text style={[styles.rankRarSub, { color: getRentColor(fund.bestRent1a, isDark), fontFamily: "Inter_500Medium" }]}>
            1A {formatRent(fund.bestRent1a)}
          </Text>
        )}
      </View>
    </Pressable>
  );
});

function RankingToggle({ tab, onTabChange, isDark }: { tab: RankingTab; onTabChange: (t: RankingTab) => void; isDark: boolean }) {
  const colors = isDark ? Colors.dark : Colors.light;
  return (
    <View style={[styles.toggleContainer, { backgroundColor: colors.background }]}>
      <View style={[styles.toggleBar, { backgroundColor: isDark ? "#1A2942" : "#E2E8F0" }]}>
        <Pressable
          testID="ranking-tab-mutuos"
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
          testID="ranking-tab-inversion"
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

export default function RankingScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const webTopPadding = Platform.OS === "web" ? 67 : 0;
  const { user } = useAuth();
  const tier = user?.subscriptionTier ?? "basico";

  const [rankingTab, setRankingTab] = useState<RankingTab>("mutuos");
  const [selectedCategoria, setSelectedCategoria] = useState("Todas");
  const [selectedCatAafm, setSelectedCatAafm] = useState("Todas");
  const [selectedMoneda, setSelectedMoneda] = useState("Todas");
  const [selectedAgfs, setSelectedAgfs] = useState<string[]>([]);
  const [sortField, setSortField] = useState<SortField>("rar");
  const [selectedSrri, setSelectedSrri] = useState("Todos");
  const [selectedPerformance, setSelectedPerformance] = useState("Todos");

  const { fondosAgrupados, isLoading, isError, refetch } = useFondos();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refetch(); } finally { setRefreshing(false); }
  }, [refetch]);

  const allAgfs = useMemo(() => {
    const set = new Set<string>();
    fondosAgrupados.forEach((f) => { if (f.agf) set.add(f.agf); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [fondosAgrupados]);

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

  const toggleAgf = useCallback((agf: string) => {
    if (Platform.OS !== "web") Haptics.selectionAsync();
    setSelectedAgfs((prev) =>
      prev.includes(agf) ? prev.filter((a) => a !== agf) : [...prev, agf]
    );
  }, []);

  const rankedFondos = useMemo(() => {
    let filtered = fondosAgrupados;
    if (selectedMoneda !== "Todas") {
      filtered = filtered.filter((f) => f.moneda === selectedMoneda);
    }
    if (selectedCategoria !== "Todas") {
      filtered = filtered.filter((f) => f.categoria === selectedCategoria);
    }
    if (selectedCatAafm !== "Todas") {
      filtered = filtered.filter((f) => f.categoriaDetalle === selectedCatAafm);
    }
    if (selectedAgfs.length > 0) {
      filtered = filtered.filter((f) => selectedAgfs.includes(f.agf));
    }
    if (selectedSrri !== "Todos") {
      filtered = filtered.filter((f) => {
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
      filtered = filtered.filter((f) => {
        if (selectedPerformance === "sin") return f.bestPerformanceRating === null;
        if (f.bestPerformanceRating === null) return false;
        const r = Math.round(f.bestPerformanceRating);
        return r === Number(selectedPerformance);
      });
    }
    return filtered
      .filter((f) => getSortValue(f, sortField) !== null)
      .sort((a, b) => {
        const va = getSortValue(a, sortField) ?? -Infinity;
        const vb = getSortValue(b, sortField) ?? -Infinity;
        return vb - va;
      });
  }, [fondosAgrupados, selectedCategoria, selectedCatAafm, selectedMoneda, selectedAgfs, sortField, selectedSrri, selectedPerformance]);

  const totalInCategory = useMemo(() => {
    let base = fondosAgrupados;
    if (selectedMoneda !== "Todas") base = base.filter((f) => f.moneda === selectedMoneda);
    if (selectedCategoria !== "Todas") base = base.filter((f) => f.categoria === selectedCategoria);
    if (selectedCatAafm !== "Todas") base = base.filter((f) => f.categoriaDetalle === selectedCatAafm);
    if (selectedAgfs.length > 0) base = base.filter((f) => selectedAgfs.includes(f.agf));
    if (selectedSrri !== "Todos") {
      base = base.filter((f) => {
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
      base = base.filter((f) => {
        if (selectedPerformance === "sin") return f.bestPerformanceRating === null;
        if (f.bestPerformanceRating === null) return false;
        return Math.round(f.bestPerformanceRating) === Number(selectedPerformance);
      });
    }
    return base.length;
  }, [fondosAgrupados, selectedCategoria, selectedCatAafm, selectedMoneda, selectedAgfs, selectedSrri, selectedPerformance]);

  const [fiSortField, setFiSortField] = useState<FISortField>("bestRent1aPrecio");
  const [fiSelectedTipo, setFiSelectedTipo] = useState("Todos");
  const [fiSelectedAdmin, setFiSelectedAdmin] = useState("Todos");
  const [fiSelectedAcafi, setFiSelectedAcafi] = useState("Todos");
  const [fiSelectedMoneda, setFiSelectedMoneda] = useState("Todos");
  const [fiRefreshing, setFiRefreshing] = useState(false);

  const { data: fiData, isLoading: fiLoading, isError: fiError, refetch: fiRefetch } = useQuery<FIRankingResponse>({
    queryKey: ["/api/fi-ranking"],
    staleTime: 1000 * 60 * 15,
    refetchOnWindowFocus: false,
  });

  const onFiRefresh = useCallback(async () => {
    setFiRefreshing(true);
    try { await fiRefetch(); } finally { setFiRefreshing(false); }
  }, [fiRefetch]);

  const fiFunds = fiData?.funds || [];

  const fiTipoChips = useMemo(() => {
    const set = new Set<string>();
    for (const f of fiFunds) { if (f.tipo) set.add(f.tipo); }
    return ["Todos", ...Array.from(set).sort()];
  }, [fiFunds]);

  const fiAdminChips = useMemo(() => {
    const set = new Set<string>();
    for (const f of fiFunds) {
      const short = shortenAdmin(f.administradora);
      if (!set.has(short)) set.add(short);
    }
    return ["Todos", ...Array.from(set).sort()];
  }, [fiFunds]);

  const fiAcafiChips = useMemo(() => {
    const set = new Set<string>();
    for (const f of fiFunds) { if (f.categoriaAcafi) set.add(f.categoriaAcafi); }
    return ["Todos", ...Array.from(set).sort()];
  }, [fiFunds]);

  const fiMonedaChips = useMemo(() => {
    const set = new Set<string>();
    for (const f of fiFunds) { if (f.currency) set.add(f.currency); }
    return ["Todos", ...Array.from(set).sort()];
  }, [fiFunds]);

  const fiRankedFunds = useMemo(() => {
    let filtered = fiFunds;
    if (fiSelectedTipo !== "Todos") filtered = filtered.filter((f) => f.tipo === fiSelectedTipo);
    if (fiSelectedAdmin !== "Todos") filtered = filtered.filter((f) => shortenAdmin(f.administradora) === fiSelectedAdmin);
    if (fiSelectedAcafi !== "Todos") filtered = filtered.filter((f) => f.categoriaAcafi === fiSelectedAcafi);
    if (fiSelectedMoneda !== "Todos") filtered = filtered.filter((f) => f.currency === fiSelectedMoneda);
    return filtered
      .filter((f) => f[fiSortField] !== null)
      .sort((a, b) => {
        const va = a[fiSortField] as number ?? -Infinity;
        const vb = b[fiSortField] as number ?? -Infinity;
        return vb - va;
      });
  }, [fiFunds, fiSelectedTipo, fiSelectedAdmin, fiSelectedAcafi, fiSelectedMoneda, fiSortField]);

  const renderChipRow = (
    label: string, items: string[], selected: string, onSelect: (v: string) => void
  ) => (
    <View style={styles.filterGroup}>
      <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
        {label}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {items.map((item) => (
          <Pressable
            key={item}
            onPress={() => {
              if (Platform.OS !== "web") Haptics.selectionAsync();
              onSelect(item);
            }}
            accessibilityLabel={`${label} ${item}`}
            accessibilityRole="button"
            accessibilityState={{ selected: selected === item }}
            style={[
              styles.chip,
              {
                backgroundColor: selected === item ? colors.chipBgActive : colors.chipBg,
                borderColor: selected === item ? Colors.petrol : colors.cardBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                {
                  color: selected === item ? colors.chipTextActive : colors.chipText,
                  fontFamily: selected === item ? "Inter_600SemiBold" : "Inter_500Medium",
                },
              ]}
            >
              {item}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );

  const renderFIRankingHeader = () => (
    <View>
      <HeaderWrap isDark={isDark} style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}>
        <View style={styles.headerBrandRow}>
          <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
          <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
            <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
          </Pressable>
        </View>
        <View style={styles.headerContent}>
          <View>
            <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold", color: "#FFFFFF" }]}>Ranking</Text>
            <Text style={[styles.headerSubtitle, { fontFamily: "Inter_400Regular", color: "#94A3B8" }]}>
              Fondos de inversión por rentabilidad
            </Text>
          </View>
          <View style={styles.headerStat}>
            <Text style={[styles.headerStatValue, { fontFamily: "Inter_700Bold", color: Colors.petrolLight }]}>
              {fiRankedFunds.length}
            </Text>
            <Text style={[styles.headerStatLabel, { fontFamily: "Inter_400Regular", color: "#94A3B8" }]}>
              de {fiFunds.length}
            </Text>
          </View>
        </View>
      </HeaderWrap>
      <RankingToggle tab={rankingTab} onTabChange={setRankingTab} isDark={isDark} />

      <View style={[styles.filtersSection, { backgroundColor: colors.background }]}>
        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
            Ordenar por
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {FI_SORT_OPTIONS.map((opt) => (
              <Pressable
                key={opt.key}
                onPress={() => {
                  if (Platform.OS !== "web") Haptics.selectionAsync();
                  setFiSortField(opt.key);
                }}
                accessibilityLabel={`Ordenar por ${opt.label}`}
                accessibilityRole="button"
                accessibilityState={{ selected: fiSortField === opt.key }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: fiSortField === opt.key ? Colors.petrol : colors.chipBg,
                    borderColor: fiSortField === opt.key ? Colors.petrol : colors.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: fiSortField === opt.key ? "#FFFFFF" : colors.chipText,
                      fontFamily: fiSortField === opt.key ? "Inter_600SemiBold" : "Inter_500Medium",
                    },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {renderChipRow("Moneda", fiMonedaChips, fiSelectedMoneda, setFiSelectedMoneda)}
        {renderChipRow("Administradora", fiAdminChips, fiSelectedAdmin, setFiSelectedAdmin)}
        {renderChipRow("Tipo de Fondo", fiTipoChips, fiSelectedTipo, setFiSelectedTipo)}
        {fiAcafiChips.length > 1 && renderChipRow("Categoría ACAFI", fiAcafiChips, fiSelectedAcafi, setFiSelectedAcafi)}
      </View>

      <View style={[styles.listHeader, { backgroundColor: colors.background }]}>
        <View style={styles.listHeaderRow}>
          <Ionicons name="trophy" size={18} color={Colors.petrol} />
          <Text style={[styles.listHeaderTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
            {fiSelectedTipo === "Todos" && fiSelectedAdmin === "Todos" && fiSelectedAcafi === "Todos" && fiSelectedMoneda === "Todos"
              ? "Todos los FI"
              : `${fiRankedFunds.length} fondos encontrados`}
          </Text>
        </View>
        <Text style={[styles.listHeaderSub, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
          Ordenados por rentabilidad {FI_SORT_OPTIONS.find((o) => o.key === fiSortField)?.label} (Valor Cuota, sin dividendos)
        </Text>
      </View>
    </View>
  );

  if (tier === "basico") {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWrap isDark={isDark} style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}>
          <View style={styles.headerBrandRow}>
            <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
            <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
              <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
            </Pressable>
          </View>
          <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold", color: "#FFFFFF" }]}>Ranking</Text>
          <Text style={[styles.headerSubtitle, { fontFamily: "Inter_400Regular", color: "#94A3B8" }]}>
            Ranking de fondos por rentabilidad
          </Text>
        </HeaderWrap>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <UpgradePrompt
            feature="Ranking de Fondos"
            description="Suscríbase a Pro para acceder al ranking completo de fondos"
          />
        </View>
      </View>
    );
  }

  if (rankingTab === "inversion") {
    if ((fiLoading || fiError) && fiFunds.length === 0) {
      return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <HeaderWrap isDark={isDark} style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}>
            <View style={styles.headerBrandRow}>
              <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
              <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
                <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
              </Pressable>
            </View>
            <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold", color: "#FFFFFF" }]}>Ranking</Text>
          </HeaderWrap>
          <RankingToggle tab={rankingTab} onTabChange={setRankingTab} isDark={isDark} />
          <View style={styles.loadingContainer}>
            {fiError ? (
              <>
                <Feather name="alert-circle" size={48} color={colors.textTertiary} />
                <Text style={[styles.loadingText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                  Error al cargar datos FI
                </Text>
                <Pressable
                  onPress={onFiRefresh}
                  style={[styles.chip, { backgroundColor: Colors.petrol, borderColor: Colors.petrol, marginTop: 12 }]}
                >
                  <Text style={[styles.chipText, { color: "#FFFFFF", fontFamily: "Inter_600SemiBold" }]}>Reintentar</Text>
                </Pressable>
              </>
            ) : (
              <>
                <ActivityIndicator size="large" color={Colors.petrol} />
                <Text style={[styles.loadingText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                  Cargando rentabilidades FI...
                </Text>
              </>
            )}
          </View>
        </View>
      );
    }

    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <FlatList
          data={fiRankedFunds}
          keyExtractor={(item) => item.rut}
          renderItem={({ item, index }) => (
            <FIRankingCard fund={item} rank={index + 1} isDark={isDark} sortField={fiSortField} />
          )}
          ListHeaderComponent={renderFIRankingHeader()}
          ListFooterComponent={<View style={{ height: 100 }} />}
          contentContainerStyle={[styles.listContent, { paddingBottom: Platform.OS === "web" ? 34 + 84 : insets.bottom + 100 }]}
          showsVerticalScrollIndicator={false}
          initialNumToRender={20}
          maxToRenderPerBatch={25}
          windowSize={10}
          refreshControl={<RefreshControl refreshing={fiRefreshing} onRefresh={onFiRefresh} tintColor={Colors.petrol} colors={[Colors.petrol]} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Feather name="bar-chart-2" size={48} color={colors.textTertiary} />
              <Text style={[styles.emptyText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                Sin datos para este periodo
              </Text>
            </View>
          }
        />
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWrap isDark={isDark} style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}>
          <View style={styles.headerBrandRow}>
            <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
            <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
              <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
            </Pressable>
          </View>
          <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold", color: "#FFFFFF" }]}>Ranking</Text>
        </HeaderWrap>
        <RankingToggle tab={rankingTab} onTabChange={setRankingTab} isDark={isDark} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.petrol} />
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

  const renderHeader = () => (
    <View>
      <HeaderWrap isDark={isDark} style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}>
        <View style={styles.headerBrandRow}>
          <Image source={require("@/assets/images/altrus-logo.png")} style={styles.headerLogo} resizeMode="contain" />
          <Pressable onPress={() => router.push("/profile")} style={styles.profileBtnAbsolute} accessibilityRole="button" accessibilityLabel="Mi cuenta" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="profile-button">
            <Ionicons name="person-circle-outline" size={26} color="#FFFFFF" />
          </Pressable>
        </View>
        <View style={styles.headerContent}>
          <View>
            <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold", color: "#FFFFFF" }]}>Ranking</Text>
            <Text style={[styles.headerSubtitle, { fontFamily: "Inter_400Regular", color: "#94A3B8" }]}>
              Fondos ordenados por rendimiento
            </Text>
          </View>
          <View style={styles.headerStat}>
            <Text style={[styles.headerStatValue, { fontFamily: "Inter_700Bold", color: Colors.petrolLight }]}>
              {rankedFondos.length}
            </Text>
            <Text style={[styles.headerStatLabel, { fontFamily: "Inter_400Regular", color: "#94A3B8" }]}>
              de {totalInCategory}
            </Text>
          </View>
        </View>
      </HeaderWrap>
      <RankingToggle tab={rankingTab} onTabChange={setRankingTab} isDark={isDark} />

      <View style={[styles.filtersSection, { backgroundColor: colors.background }]}>
        <View style={styles.filterGroup}>
          <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
            Ordenar por
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {SORT_OPTIONS.map((opt) => (
              <Pressable
                key={opt.key}
                onPress={() => {
                  if (Platform.OS !== "web") Haptics.selectionAsync();
                  setSortField(opt.key);
                }}
                accessibilityLabel={`Ordenar por ${opt.label}`}
                accessibilityRole="button"
                accessibilityState={{ selected: sortField === opt.key }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: sortField === opt.key ? Colors.petrol : colors.chipBg,
                    borderColor: sortField === opt.key ? Colors.petrol : colors.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: sortField === opt.key ? "#FFFFFF" : colors.chipText,
                      fontFamily: sortField === opt.key ? "Inter_600SemiBold" : "Inter_500Medium",
                    },
                  ]}
                >
                  {opt.label}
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
            {MONEDAS.map((m) => (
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
                  {m === "Todas" ? "Todas" : m === "CLP" ? "CLP (Peso)" : m === "USD" ? "USD (Dolar)" : m}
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
            {CATEGORIES.map((cat) => (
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

        <View style={styles.filterGroup}>
          <View style={styles.filterLabelRow}>
            <Text style={[styles.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
              Administradora
            </Text>
            {selectedAgfs.length > 0 && (
              <Pressable onPress={() => setSelectedAgfs([])} accessibilityLabel="Limpiar filtros de administradora" accessibilityRole="button">
                <Text style={[styles.clearFilterText, { color: Colors.petrol, fontFamily: "Inter_500Medium" }]}>
                  Limpiar ({selectedAgfs.length})
                </Text>
              </Pressable>
            )}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {allAgfs.map((agf) => {
              const isSelected = selectedAgfs.includes(agf);
              return (
                <Pressable
                  key={agf}
                  onPress={() => toggleAgf(agf)}
                  accessibilityLabel={`Administradora ${agf}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: isSelected ? Colors.petrol : colors.chipBg,
                      borderColor: isSelected ? Colors.petrol : colors.cardBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: isSelected ? "#FFFFFF" : colors.chipText,
                        fontFamily: isSelected ? "Inter_600SemiBold" : "Inter_500Medium",
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {agf}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>

      <View style={[styles.listHeader, { backgroundColor: colors.background }]}>
        <View style={styles.listHeaderRow}>
          <Ionicons name="trophy" size={18} color={Colors.petrol} />
          <Text style={[styles.listHeaderTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
            {selectedCategoria === "Todas" ? "Todos los Fondos" : selectedCategoria}
          </Text>
        </View>
        <Text style={[styles.listHeaderSub, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
          {sortField === "rar"
            ? "Ordenados por retorno ajustado por riesgo (RAR)"
            : `Ordenados por rentabilidad ${SORT_OPTIONS.find((o) => o.key === sortField)?.label}`}
        </Text>
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={rankedFondos}
        keyExtractor={(item) => String(item.foRun)}
        renderItem={({ item, index }) => (
          <RankingCard fondo={item} rank={index + 1} isDark={isDark} sortField={sortField} />
        )}
        ListHeaderComponent={renderHeader()}
        ListFooterComponent={<DisclaimerBanner compact />}
        contentContainerStyle={[styles.listContent, { paddingBottom: Platform.OS === "web" ? 34 + 84 : insets.bottom + 100 }]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={20}
        maxToRenderPerBatch={25}
        windowSize={10}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.petrol} colors={[Colors.petrol]} />}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Feather name="bar-chart-2" size={48} color={colors.textTertiary} />
            <Text style={[styles.emptyText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
              Sin datos para esta categoria
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 16 },
  headerBrandRow: { alignItems: "center", marginBottom: 12, position: "relative" as const },
  headerLogo: { height: 125, width: 380, alignSelf: "center" as const },
  profileBtnAbsolute: { position: "absolute" as const, right: 0, top: 40, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center", alignItems: "center" },
  headerContent: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerTitle: { fontSize: 26, color: "#FFFFFF", letterSpacing: -0.5 },
  headerSubtitle: { fontSize: 13, color: "#94A3B8", marginTop: 2 },
  headerStat: { alignItems: "center" },
  headerStatValue: { fontSize: 22, color: Colors.petrolLight },
  headerStatLabel: { fontSize: 11, color: "#94A3B8", marginTop: 2 },
  filtersSection: { paddingTop: 12, paddingBottom: 4, gap: 10 },
  filterGroup: { gap: 6 },
  filterLabel: { fontSize: 12, paddingHorizontal: 20 },
  filterLabelRow: { flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const, paddingHorizontal: 20 },
  clearFilterText: { fontSize: 12 },
  filterRow: { paddingHorizontal: 16, gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: { fontSize: 13 },
  listHeader: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10 },
  listHeaderRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  listHeaderTitle: { fontSize: 18 },
  listHeaderSub: { fontSize: 12 },
  listContent: {},
  rankCard: {
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rankLeft: {},
  rankBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  rankNumber: { fontSize: 14 },
  rankCenter: { flex: 1 },
  rankNombre: { fontSize: 14, marginBottom: 2 },
  rankAgf: { fontSize: 12, marginBottom: 4 },
  rankMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  rankCat: { fontSize: 10 },
  rankSrriBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  rankSrriText: { fontSize: 9 },
  rankRight: { alignItems: "flex-end", minWidth: 70 },
  rankValue: { fontSize: 17 },
  rankValueLabel: { fontSize: 10, marginTop: 2 },
  rankRarSub: { fontSize: 10, marginTop: 2 },
  emptyState: { alignItems: "center", justifyContent: "center", paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 16 },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  loadingText: { fontSize: 16, textAlign: "center" as const },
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
