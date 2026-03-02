import React, { useState, useMemo, useCallback } from "react";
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

interface FISerieReturn {
  serie: string;
  moneda: string;
  rentMtd: number | null;
  rent3m: number | null;
  rent6m: number | null;
  rentYtd: number | null;
  rent1a: number | null;
  rent3a: number | null;
  rent5a: number | null;
}

interface FIFund {
  rut: string;
  name: string;
  administradora: string;
  tipo: string;
  currency: string;
  categoriaAcafi: string;
  lastValueCuota: number;
  date: string;
  serie: string;
  totalInstruments: number;
  topIssuers: { name: string; percentage: number; instrument: string }[];
  assetClassDist: Record<string, number>;
  returns: FISerieReturn[] | null;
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
  };
  for (const [key, short] of Object.entries(knownShort)) {
    if (upper.includes(key)) return short;
  }
  const words = name.split(" ").filter(Boolean);
  if (words.length >= 2) return words.slice(0, 2).join(" ");
  return name;
}

const PERIOD_LABELS: { key: keyof FISerieReturn; label: string }[] = [
  { key: "rentMtd", label: "MTD" },
  { key: "rent3m", label: "3M" },
  { key: "rent6m", label: "6M" },
  { key: "rentYtd", label: "YTD" },
  { key: "rent1a", label: "1A" },
  { key: "rent3a", label: "3A" },
  { key: "rent5a", label: "5A" },
];

function fmtRent(v: number | null): string {
  if (v === null || v === undefined) return "—";
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function rentColor(v: number | null, isDark: boolean): string {
  if (v === null || v === undefined) return isDark ? "#64748B" : "#94A3B8";
  if (v > 0) return isDark ? "#34D399" : "#059669";
  if (v < 0) return isDark ? "#F87171" : "#DC2626";
  return isDark ? "#94A3B8" : "#64748B";
}

const ASSET_COLORS_CARD: Record<string, string> = {
  CFM: "#3B82F6",
  OIIF: "#10B981",
  CFI: "#8B5CF6",
  BE: "#F59E0B",
  ACC: "#EF4444",
  DPF: "#06B6D4",
  BEC: "#EC4899",
  LH: "#14B8A6",
  BONOS: "#6366F1",
  IFNR: "#F97316",
  CFIE: "#8B5CF6",
  BPF: "#0EA5E9",
  PE: "#F97316",
  ACCEXT: "#DC2626",
  BEXT: "#7C3AED",
  BB: "#3B82F6",
  BS: "#06B6D4",
  BTP: "#10B981",
  CD: "#F59E0B",
  DP: "#EC4899",
};

function FIFundCard({ fund, isDark }: { fund: FIFund; isDark: boolean }) {
  const colors = isDark ? Colors.dark : Colors.light;
  const cuotaStr = fund.lastValueCuota
    ? fund.lastValueCuota.toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 4 })
    : "—";

  const shortAdmin = shortenAdmin(fund.administradora);

  const handlePress = () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: "/fi-fondo/[rut]", params: { rut: fund.rut } });
  };

  const hasReturns = fund.returns && fund.returns.length > 0;
  const assetEntries = Object.entries(fund.assetClassDist || {})
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  const hasAssets = assetEntries.length > 0;
  const topIssuer = fund.topIssuers && fund.topIssuers.length > 0 ? fund.topIssuers[0] : null;

  return (
    <Pressable
      onPress={handlePress}
      testID={`fi-fund-card-${fund.rut}`}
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
        <View style={{ flex: 1 }}>
          <Text style={[s.fundName, { color: colors.text }]} numberOfLines={2}>
            {fund.name}
          </Text>
          <Text style={[s.adminText, { color: colors.textSecondary }]} numberOfLines={1}>
            {shortAdmin}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" as const }}>
          <Text style={[s.cuotaVal, { color: Colors.emerald }]}>{"$" + cuotaStr}</Text>
          <Text style={[s.dateText, { color: colors.textTertiary }]}>
            {fund.date}{fund.serie ? (" · " + fund.serie) : ""}
          </Text>
        </View>
      </View>

      {hasReturns && (
        <View style={[s.returnsSection, { borderTopColor: colors.separator }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View>
              <View style={s.returnsHeaderRow}>
                <View style={s.returnsSerieLabelCell} />
                {PERIOD_LABELS.map(p => (
                  <View key={p.label} style={s.returnsPeriodCell}>
                    <Text style={[s.returnsPeriodLabel, { color: colors.textTertiary }]}>{p.label}</Text>
                  </View>
                ))}
              </View>
              {fund.returns!.map((sr) => (
                <View key={sr.serie} style={s.returnsDataRow}>
                  <View style={s.returnsSerieLabelCell}>
                    <Text style={[s.returnsSerieText, { color: Colors.emerald }]} numberOfLines={1}>
                      {sr.serie}
                    </Text>
                  </View>
                  {PERIOD_LABELS.map(p => (
                    <View key={p.label} style={s.returnsPeriodCell}>
                      <Text style={[s.returnsValue, { color: rentColor(sr[p.key] as number | null, isDark) }]}>
                        {fmtRent(sr[p.key] as number | null)}
                      </Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      )}

      {!hasReturns && hasAssets && (
        <View style={[s.assetBarSection, { borderTopColor: colors.separator }]}>
          <View style={s.assetBarContainer}>
            {assetEntries.map(([cls, pct], i) => (
              <View
                key={cls}
                style={{
                  flex: pct,
                  height: 6,
                  backgroundColor: ASSET_COLORS_CARD[cls] || "#94A3B8",
                  borderTopLeftRadius: i === 0 ? 3 : 0,
                  borderBottomLeftRadius: i === 0 ? 3 : 0,
                  borderTopRightRadius: i === assetEntries.length - 1 ? 3 : 0,
                  borderBottomRightRadius: i === assetEntries.length - 1 ? 3 : 0,
                }}
              />
            ))}
          </View>
          <View style={s.assetLabelsRow}>
            {assetEntries.slice(0, 4).map(([cls, pct]) => (
              <View key={cls} style={s.assetLabelItem}>
                <View style={[s.assetDot, { backgroundColor: ASSET_COLORS_CARD[cls] || "#94A3B8" }]} />
                <Text style={[s.assetLabelText, { color: colors.textTertiary }]}>
                  {cls} {pct.toFixed(1)}%
                </Text>
              </View>
            ))}
            {assetEntries.length > 4 && (
              <Text style={[s.assetLabelText, { color: colors.textTertiary }]}>
                +{assetEntries.length - 4}
              </Text>
            )}
          </View>
          {topIssuer && (
            <Text style={[s.topIssuerText, { color: colors.textSecondary }]} numberOfLines={1}>
              Principal: {topIssuer.name} ({topIssuer.percentage.toFixed(1)}%)
            </Text>
          )}
        </View>
      )}

      <View style={s.fondoCardBottom}>
        {fund.categoriaAcafi ? (
          <View style={[s.tag, { backgroundColor: "rgba(168,85,247,0.1)" }]}>
            <Text style={[s.tagText, { color: "#A855F7" }]}>{fund.categoriaAcafi}</Text>
          </View>
        ) : null}
        <View style={[s.tag, { backgroundColor: "rgba(59,130,246,0.1)" }]}>
          <Text style={[s.tagText, { color: "#3B82F6" }]}>{fund.tipo || "FI"}</Text>
        </View>
        <View style={[s.tag, { backgroundColor: isDark ? "rgba(16,185,129,0.1)" : "rgba(16,185,129,0.06)" }]}>
          <Ionicons name="pie-chart-outline" size={10} color={Colors.emerald} />
          <Text style={[s.tagText, { color: Colors.emerald }]}>
            {String(fund.totalInstruments)} inst.
          </Text>
        </View>
        {fund.currency ? (
          <View style={[s.tag, { backgroundColor: "rgba(148, 163, 184, 0.08)" }]}>
            <Text style={[s.tagText, { color: colors.textTertiary }]}>
              {fund.currency}
            </Text>
          </View>
        ) : null}
        <View style={[s.tag, { backgroundColor: isDark ? "rgba(148,163,184,0.1)" : "rgba(148,163,184,0.06)" }]}>
          <Text style={[s.tagText, { color: colors.textTertiary }]}>{"RUT " + fund.rut}</Text>
        </View>
      </View>
    </Pressable>
  );
}

export default function FIFundsListView({
  isDark,
  headerComponent,
}: {
  isDark: boolean;
  headerComponent?: React.ReactElement;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
  const [search, setSearch] = useState("");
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
            style={[
              s.chip,
              {
                backgroundColor: selected === item ? colors.chipBgActive : colors.chipBg,
                borderColor: selected === item ? Colors.emerald : colors.cardBorder,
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

  const renderFIHeader = () => (
    <View>
      {headerComponent}

      <View style={[s.filtersSection, { backgroundColor: colors.background }]}>
        {renderChipRow("Administradora", adminChips, selectedAdmin, setSelectedAdmin)}
        {renderChipRow("Tipo de Fondo", tipoChips, selectedTipo, setSelectedTipo)}
        {acafiChips.length > 1 && renderChipRow("Categoría ACAFI", acafiChips, selectedAcafi, setSelectedAcafi)}
      </View>

      <View style={[s.listHeader, { backgroundColor: colors.background }]}>
        <View style={[s.searchBar, { backgroundColor: isDark ? "#1A2942" : "#F1F5F9" }]}>
          <Feather name="search" size={16} color={colors.textTertiary} />
          <TextInput
            placeholder="Buscar fondo de inversión..."
            placeholderTextColor={colors.textTertiary}
            value={search}
            onChangeText={setSearch}
            style={[s.searchInput, { color: colors.text, fontFamily: "Inter_400Regular" }]}
            autoCorrect={false}
            autoCapitalize="none"
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch("")}>
              <Feather name="x" size={16} color={colors.textTertiary} />
            </Pressable>
          )}
        </View>

        <View style={s.statsRow}>
          <Ionicons name="business-outline" size={14} color={Colors.emerald} />
          <Text style={[s.statsText, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
            {scanning
              ? "Escaneando fondos..."
              : search || selectedAdmin !== "Todos" || selectedTipo !== "Todos" || selectedAcafi !== "Todos"
                ? `${filteredFunds.length} fondos encontrados`
                : `Todos los Fondos (${funds.length})`}
          </Text>
          {scanning && <ActivityIndicator size="small" color={Colors.emerald} style={{ marginLeft: 6 }} />}
        </View>
      </View>
    </View>
  );

  if (isLoading && funds.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {headerComponent}
        <View style={s.centered}>
          <ActivityIndicator size="large" color={Colors.emerald} />
          <Text style={[s.centeredText, { color: colors.textSecondary }]}>
            Cargando fondos de inversión...
          </Text>
          <Text style={[s.centeredSub, { color: colors.textTertiary }]}>
            Esto puede tomar unos segundos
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
      ListHeaderComponent={renderFIHeader}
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
          tintColor={Colors.emerald}
          colors={[Colors.emerald]}
        />
      }
      ListEmptyComponent={
        <View style={s.centered}>
          <Feather name="search" size={48} color={colors.textTertiary} />
          <Text style={[s.centeredText, { color: colors.textSecondary }]}>
            {scanning ? "Escaneando fondos de inversión..." : "No se encontraron fondos"}
          </Text>
          {scanning && (
            <Text style={[s.centeredSub, { color: colors.textTertiary }]}>
              El primer escaneo puede tomar unos minutos
            </Text>
          )}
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
    gap: 10,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
  fundName: { fontSize: 14, fontFamily: "Inter_600SemiBold", lineHeight: 18 },
  adminText: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 3 },
  cuotaVal: { fontSize: 17, fontFamily: "Inter_700Bold" },
  dateText: { fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 2 },
  fondoCardBottom: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  tagText: { fontSize: 10, fontFamily: "Inter_500Medium" },
  returnsSection: { borderTopWidth: 1, paddingTop: 8 },
  returnsHeaderRow: { flexDirection: "row", alignItems: "center", marginBottom: 2 },
  returnsDataRow: { flexDirection: "row", alignItems: "center", paddingVertical: 2 },
  returnsSerieLabelCell: { width: 52, paddingRight: 4 },
  returnsSerieText: { fontSize: 10, fontFamily: "Inter_600SemiBold" },
  returnsPeriodCell: { width: 56, alignItems: "center" as const },
  assetBarSection: { borderTopWidth: 1, paddingTop: 8, gap: 6 },
  assetBarContainer: { flexDirection: "row", height: 6, borderRadius: 3, overflow: "hidden" as const },
  assetLabelsRow: { flexDirection: "row", flexWrap: "wrap" as const, gap: 8, alignItems: "center" as const },
  assetLabelItem: { flexDirection: "row", alignItems: "center" as const, gap: 3 },
  assetDot: { width: 6, height: 6, borderRadius: 3 },
  assetLabelText: { fontSize: 9, fontFamily: "Inter_500Medium" },
  topIssuerText: { fontSize: 10, fontFamily: "Inter_400Regular" },
  returnsPeriodLabel: { fontSize: 9, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" as const },
  returnsValue: { fontSize: 10, fontFamily: "Inter_500Medium" },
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
