import React, { useState, useMemo, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
  TextInput,
  ScrollView,
  RefreshControl,
  Platform,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Ionicons, Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";

interface FISerie {
  serie: string;
  moneda: string;
  valor_cuota: number;
  fecha: string;
  patrimonio: number;
  aportantes: string;
}

interface FIFund {
  rut: string;
  name: string;
  administradora: string;
  tipo: string;
  currency: string;
  categoriaAcafi: string;
  series: FISerie[];
  nSeries: number;
  ultimoPeriodoCartera: string;
}

interface FIFundsResponse {
  funds: FIFund[];
  total: number;
  scanning: boolean;
  lastScan: string | null;
}

function shortenAdmin(name: string): string {
  if (!name) return "Sin info";
  const upper = name.toUpperCase();
  const knownShort: Record<string, string> = {
    BANCHILE: "Banchile",
    "BCI ASSET": "BCI Asset",
    "BICE INVERSIONES": "BICE",
    "BTG PACTUAL": "BTG Pactual",
    CREDICORP: "Credicorp",
    SECURITY: "Security",
    FYNSA: "Fynsa",
    LARRAIN: "LarrainVial",
    LARRAINVIAL: "LarrainVial",
    MONEDA: "Moneda",
    AMERIS: "Ameris",
    ASSET: "Asset",
    FALCOM: "Falcom",
    HMC: "HMC",
    MBI: "MBI",
    NEORENTAS: "Neorentas",
    NVS: "NVS",
    PENTA: "Penta",
    AMICORP: "Amicorp",
    LAB: "LAB Capital",
    TOESCA: "Toesca",
    COMPASS: "Compass",
    SARTOR: "Sartor",
    INDEPENDENCIA: "Independencia",
    NEVASA: "Nevasa",
    LANDMARK: "Landmark",
    SURA: "SURA",
    QUEST: "Quest",
    ZURICH: "Zurich",
    ITAU: "Itaú",
    SCOTIA: "Scotiabank",
    SANTANDER: "Santander",
  };
  for (const [key, short] of Object.entries(knownShort)) {
    if (upper.includes(key)) return short;
  }
  const words = name.split(" ").filter(Boolean);
  if (words.length >= 2) return words.slice(0, 2).join(" ");
  return name;
}

const FIFundCard = React.memo(function FIFundCard({ fund, isDark }: { fund: FIFund; isDark: boolean }) {
  const colors = isDark ? Colors.dark : Colors.light;

  const shortAdmin = shortenAdmin(fund.administradora);

  const handlePress = () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: "/fi-fondo/[rut]", params: { rut: fund.rut } });
  };

  return (
    <Pressable
      onPress={handlePress}
      testID={`fi-fund-card-${fund.rut}`}
      accessibilityLabel={`Fondo de inversión ${fund.name}, ${shortAdmin}`}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.cardBorder,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      <View style={s.cardTop}>
        <View style={s.cardInfo}>
          <Text
            style={[s.fundName, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}
            numberOfLines={1}
          >
            {fund.name}
          </Text>
          <Text style={[s.adminText, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
            {shortAdmin}
          </Text>
        </View>
      </View>
      <View style={s.fondoCardBottom}>
        {fund.categoriaAcafi ? (
          <View style={[s.badge, { backgroundColor: "rgba(168,85,247,0.1)" }]}>
            <Text style={[s.badgeText, { color: "#A855F7", fontFamily: "Inter_500Medium" }]}>
              {fund.categoriaAcafi}
            </Text>
          </View>
        ) : null}
        <View style={[s.badge, { backgroundColor: isDark ? "rgba(27,58,75,0.1)" : "rgba(27,58,75,0.06)" }]}>
          <Text style={[s.badgeText, { color: Colors.petrol, fontFamily: "Inter_500Medium" }]}>
            {fund.tipo || "FI"}
          </Text>
        </View>
        <View style={[s.badge, { backgroundColor: fund.currency === "USD" ? "rgba(59,130,246,0.1)" : "rgba(148,163,184,0.08)" }]}>
          <Text style={[s.badgeText, { color: fund.currency === "USD" ? (isDark ? "#60A5FA" : "#2563EB") : colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
            {fund.currency || "CLP"}
          </Text>
        </View>
        <View style={s.seriesBadge}>
          <Feather name="layers" size={11} color={colors.textTertiary} />
          <Text style={[s.badgeText, { color: colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
            {fund.nSeries} {fund.nSeries === 1 ? "serie" : "series"}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});

export default function FIFundsListView({
  isDark,
  headerComponent,
  renderHeaderWithSearch,
}: {
  isDark: boolean;
  headerComponent?: React.ReactElement;
  renderHeaderWithSearch?: (searchBar: React.ReactElement) => React.ReactElement;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearchChange = useCallback((text: string) => {
    setSearchInput(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setSearch(text), 300);
  }, []);
  const handleSearchClear = useCallback(() => {
    setSearchInput("");
    setSearch("");
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);
  const [selectedTipo, setSelectedTipo] = useState("Todos");
  const [selectedAdmin, setSelectedAdmin] = useState("Todos");
  const [selectedAcafi, setSelectedAcafi] = useState("Todos");
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<FIFundsResponse>({
    queryKey: ["/api/fi-funds"],
    staleTime: 1000 * 60 * 15,
    refetchOnWindowFocus: false,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refetch(); } finally { setRefreshing(false); }
  }, [refetch]);

  const funds = data?.funds || [];
  const scanning = data?.scanning || false;

  const adminChips = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of funds) {
      const short = shortenAdmin(f.administradora);
      if (!map.has(short)) map.set(short, short);
    }
    return ["Todos", ...Array.from(map.keys()).sort()];
  }, [funds]);

  const tipoChips = useMemo(() => {
    const set = new Set<string>();
    for (const f of funds) {
      if (f.tipo) set.add(f.tipo);
    }
    return ["Todos", ...Array.from(set).sort()];
  }, [funds]);

  const acafiChips = useMemo(() => {
    const set = new Set<string>();
    for (const f of funds) {
      if (f.categoriaAcafi) set.add(f.categoriaAcafi);
    }
    return ["Todos", ...Array.from(set).sort()];
  }, [funds]);

  const filteredFunds = useMemo(() => {
    let result = funds;
    if (selectedTipo !== "Todos") {
      result = result.filter((f) => f.tipo === selectedTipo);
    }
    if (selectedAdmin !== "Todos") {
      result = result.filter((f) => shortenAdmin(f.administradora) === selectedAdmin);
    }
    if (selectedAcafi !== "Todos") {
      result = result.filter((f) => f.categoriaAcafi === selectedAcafi);
    }
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.administradora.toLowerCase().includes(q) ||
          f.rut.includes(q)
      );
    }
    return result;
  }, [funds, selectedTipo, selectedAdmin, selectedAcafi, search]);

  const renderChipRow = (
    label: string,
    items: string[],
    selected: string,
    onSelect: (v: string) => void,
    displayFn?: (v: string) => string
  ) => (
    <View style={s.filterGroup}>
      <Text style={[s.filterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
        {label}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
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
              s.chip,
              {
                backgroundColor: selected === item ? colors.chipBgActive : colors.chipBg,
                borderColor: selected === item ? Colors.petrol : colors.cardBorder,
              },
            ]}
          >
            <Text
              style={[
                s.chipText,
                {
                  color: selected === item ? colors.chipTextActive : colors.chipText,
                  fontFamily: selected === item ? "Inter_600SemiBold" : "Inter_500Medium",
                },
              ]}
            >
              {displayFn ? displayFn(item) : item}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );

  const searchBarElement = (
    <View style={[s.searchBar, { backgroundColor: isDark ? Colors.navyLight : "#F0F0EF", marginTop: 14 }]}>
      <Feather name="search" size={16} color={isDark ? "#94A3B8" : "#9CA3AF"} />
      <TextInput
        placeholder="Buscar fondo de inversión..."
        placeholderTextColor={isDark ? "#64748B" : "#9CA3AF"}
        value={searchInput}
        onChangeText={handleSearchChange}
        style={[s.searchInput, { color: isDark ? "#F1F5F9" : "#1A1A2E", fontFamily: "Inter_400Regular" }]}
        autoCorrect={false}
        autoCapitalize="none"
      />
      {searchInput.length > 0 && (
        <Pressable onPress={handleSearchClear} accessibilityLabel="Limpiar búsqueda" accessibilityRole="button">
          <Feather name="x" size={16} color={isDark ? "#94A3B8" : "#64748B"} />
        </Pressable>
      )}
    </View>
  );

  const renderFIHeader = () => (
    <View>
      {renderHeaderWithSearch ? renderHeaderWithSearch(searchBarElement) : headerComponent}

      <View style={[s.filtersSection, { backgroundColor: colors.background }]}>
        {renderChipRow("Administradora", adminChips, selectedAdmin, setSelectedAdmin)}
        {renderChipRow("Tipo de Fondo", tipoChips, selectedTipo, setSelectedTipo)}
        {acafiChips.length > 1 && renderChipRow("Categoría ACAFI", acafiChips, selectedAcafi, setSelectedAcafi)}
      </View>

      <View style={[s.listHeader, { backgroundColor: colors.background }]}>
        <View style={s.statsRow}>
          <Ionicons name="business-outline" size={14} color={Colors.petrol} />
          <Text style={[s.statsText, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
            {scanning
              ? "Cargando fondos..."
              : search || selectedAdmin !== "Todos" || selectedTipo !== "Todos" || selectedAcafi !== "Todos"
                ? `${filteredFunds.length} fondos encontrados`
                : `Todos los Fondos (${funds.length})`}
          </Text>
          {scanning && <ActivityIndicator size="small" color={Colors.petrol} style={{ marginLeft: 6 }} />}
        </View>
      </View>
    </View>
  );

  if (isLoading && funds.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {headerComponent}
        <View style={s.centered}>
          <ActivityIndicator size="large" color={Colors.petrol} />
          <Text style={[s.centeredText, { color: colors.textSecondary }]}>
            Cargando fondos de inversión...
          </Text>
        </View>
      </View>
    );
  }

  if (isError && funds.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {headerComponent}
        <View style={s.centered}>
          <Feather name="alert-circle" size={48} color={colors.negative} />
          <Text style={[s.centeredText, { color: colors.textSecondary }]}>
            Error al cargar fondos de inversión
          </Text>
        </View>
      </View>
    );
  }

  return (
    <FlatList
      data={filteredFunds}
      keyExtractor={(item) => item.rut}
      renderItem={({ item }) => <FIFundCard fund={item} isDark={isDark} />}
      ListHeaderComponent={renderFIHeader()}
      ListFooterComponent={<View style={{ height: 100 }} />}
      contentContainerStyle={s.listContent}
      showsVerticalScrollIndicator={false}
      initialNumToRender={15}
      maxToRenderPerBatch={20}
      windowSize={10}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={Colors.petrol}
          colors={[Colors.petrol]}
        />
      }
      ListEmptyComponent={
        <View style={s.centered}>
          <Feather name="search" size={48} color={colors.textTertiary} />
          <Text style={[s.centeredText, { color: colors.textSecondary }]}>
            No se encontraron fondos
          </Text>
        </View>
      }
    />
  );
}

const s = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 },
  cardInfo: { flex: 1, marginRight: 12 },
  fundName: { fontSize: 15, marginBottom: 2 },
  adminText: { fontSize: 13 },
  fondoCardBottom: { flexDirection: "row", alignItems: "center" as const, gap: 8, flexWrap: "wrap" as const },
  badge: { flexDirection: "row" as const, alignItems: "center" as const, gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 11 },
  seriesBadge: { flexDirection: "row" as const, alignItems: "center" as const, gap: 4 },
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
  listHeader: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4, gap: 12 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 12,
    gap: 10,
  },
  searchInput: { flex: 1, fontSize: 15, height: 44 },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingBottom: 8,
  },
  statsText: { fontSize: 18 },
  listContent: {},
  centered: { alignItems: "center", justifyContent: "center", paddingTop: 60, gap: 12, paddingHorizontal: 20 },
  centeredText: { fontSize: 16, fontFamily: "Inter_500Medium", textAlign: "center" },
  centeredSub: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center" },
});
