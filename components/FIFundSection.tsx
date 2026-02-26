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
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";

interface FIFund {
  rut: string;
  name: string;
  administradora: string;
  tipo: string;
  currency: string;
  lastValueCuota: number;
  date: string;
  serie: string;
  totalInstruments: number;
  topIssuers: { name: string; percentage: number; instrument: string }[];
  assetClassDist: Record<string, number>;
}

interface FIFundsResponse {
  funds: FIFund[];
  total: number;
  scanning: boolean;
  lastScan: string | null;
}

const ASSET_COLORS: Record<string, string> = {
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
};

const FI_TYPES = ["Todos", "No Rescatable", "Rescatable"];

function FIFundCard({ fund, isDark }: { fund: FIFund; isDark: boolean }) {
  const colors = isDark ? Colors.dark : Colors.light;
  const cuotaStr = fund.lastValueCuota
    ? fund.lastValueCuota.toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 4 })
    : "—";

  const assetEntries = Object.entries(fund.assetClassDist || {}).sort(([, a], [, b]) => b - a);
  const totalPct = assetEntries.reduce((sum, [, v]) => sum + v, 0) || 1;

  return (
    <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
      <View style={s.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={[s.fundName, { color: colors.text }]} numberOfLines={2}>
            {fund.name}
          </Text>
          <Text style={[s.adminText, { color: colors.textTertiary }]} numberOfLines={1}>
            {(fund.administradora || "").split(" ").slice(0, 3).join(" ")}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" as const }}>
          <Text style={[s.cuotaVal, { color: Colors.emerald }]}>{"$" + cuotaStr}</Text>
          <Text style={[s.dateText, { color: colors.textTertiary }]}>
            {fund.date}{fund.serie ? (" · " + fund.serie) : ""}
          </Text>
        </View>
      </View>

      <View style={s.tagsRow}>
        <View style={[s.tag, { backgroundColor: "rgba(59,130,246,0.1)" }]}>
          <Text style={[s.tagText, { color: "#3B82F6" }]}>{fund.tipo || "FI"}</Text>
        </View>
        <View style={[s.tag, { backgroundColor: isDark ? "rgba(16,185,129,0.1)" : "rgba(16,185,129,0.06)" }]}>
          <Ionicons name="pie-chart-outline" size={10} color={Colors.emerald} />
          <Text style={[s.tagText, { color: Colors.emerald }]}>
            {String(fund.totalInstruments)} inst.
          </Text>
        </View>
        <View style={[s.tag, { backgroundColor: isDark ? "rgba(148,163,184,0.1)" : "rgba(148,163,184,0.06)" }]}>
          <Text style={[s.tagText, { color: colors.textTertiary }]}>{fund.currency}</Text>
        </View>
        <View style={[s.tag, { backgroundColor: isDark ? "rgba(148,163,184,0.1)" : "rgba(148,163,184,0.06)" }]}>
          <Text style={[s.tagText, { color: colors.textTertiary }]}>{"RUT " + fund.rut}</Text>
        </View>
      </View>

      {assetEntries.length > 0 && (
        <View>
          <View style={s.assetBar}>
            {assetEntries.map(([k, v]) => {
              const w = Math.max(Math.round((v / totalPct) * 100), 1);
              return <View key={k} style={{ width: w + "%", height: 6, backgroundColor: ASSET_COLORS[k] || "#64748B" }} />;
            })}
          </View>
          <View style={s.assetLegend}>
            {assetEntries.slice(0, 4).map(([k, v]) => (
              <View key={k} style={s.legendItem}>
                <View style={[s.legendDot, { backgroundColor: ASSET_COLORS[k] || "#64748B" }]} />
                <Text style={[s.legendText, { color: colors.textSecondary }]}>
                  {k + " " + v.toFixed(1) + "%"}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {fund.topIssuers && fund.topIssuers.length > 0 && (
        <View style={s.issuersBox}>
          {fund.topIssuers.slice(0, 3).map((iss, idx) => (
            <View key={String(idx)} style={s.issuerRow}>
              <Text style={[s.issuerRank, { color: idx === 0 ? Colors.emerald : colors.textTertiary }]}>
                {String(idx + 1)}
              </Text>
              <Text style={[s.issuerName, { color: colors.text }]} numberOfLines={1}>
                {iss.name}
              </Text>
              <Text style={[s.issuerPct, { color: colors.textSecondary }]}>
                {iss.percentage.toFixed(1) + "%"}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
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

  const filteredFunds = useMemo(() => {
    let result = funds;
    if (selectedTipo !== "Todos") {
      result = result.filter((f) => f.tipo === selectedTipo);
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
  }, [funds, selectedTipo, search]);

  const renderFIHeader = () => (
    <View>
      {headerComponent}

      <View style={[s.searchSection, { backgroundColor: colors.background }]}>
        <View style={[s.searchBar, { backgroundColor: isDark ? "#1A2942" : "#F1F5F9" }]}>
          <Feather name="search" size={16} color={colors.textTertiary} />
          <TextInput
            placeholder="Buscar fondos de inversión..."
            placeholderTextColor={colors.textTertiary}
            value={search}
            onChangeText={setSearch}
            style={[s.searchInput, { color: colors.text, fontFamily: "Inter_400Regular" }]}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch("")}>
              <Feather name="x" size={16} color={colors.textTertiary} />
            </Pressable>
          )}
        </View>

        <View style={s.filterGroup}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
            {FI_TYPES.map((tipo) => (
              <Pressable
                key={tipo}
                onPress={() => {
                  if (Platform.OS !== "web") Haptics.selectionAsync();
                  setSelectedTipo(tipo);
                }}
                style={[
                  s.chip,
                  {
                    backgroundColor: selectedTipo === tipo ? colors.chipBgActive : colors.chipBg,
                    borderColor: selectedTipo === tipo ? Colors.emerald : colors.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    s.chipText,
                    {
                      color: selectedTipo === tipo ? colors.chipTextActive : colors.chipText,
                      fontFamily: selectedTipo === tipo ? "Inter_600SemiBold" : "Inter_500Medium",
                    },
                  ]}
                >
                  {tipo}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={s.statsRow}>
          <Ionicons name="business-outline" size={14} color={Colors.accent} />
          <Text style={[s.statsText, { color: colors.textSecondary }]}>
            {scanning ? "Escaneando fondos..." : filteredFunds.length + " fondos de inversión"}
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
  adminText: { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 3 },
  cuotaVal: { fontSize: 17, fontFamily: "Inter_700Bold" },
  dateText: { fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 2 },
  tagsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  tagText: { fontSize: 10, fontFamily: "Inter_500Medium" },
  assetBar: { flexDirection: "row", height: 6, borderRadius: 3, overflow: "hidden" },
  assetLegend: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 3 },
  legendDot: { width: 7, height: 7, borderRadius: 2 },
  legendText: { fontSize: 10, fontFamily: "Inter_500Medium" },
  issuersBox: { gap: 2 },
  issuerRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 2 },
  issuerRank: { width: 14, fontSize: 11, fontFamily: "Inter_700Bold", textAlign: "center" },
  issuerName: { flex: 1, fontSize: 11, fontFamily: "Inter_500Medium" },
  issuerPct: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  searchSection: { paddingHorizontal: 16, paddingTop: 14, gap: 12 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 12,
    gap: 10,
  },
  searchInput: { flex: 1, fontSize: 15, height: 44 },
  filterGroup: { gap: 6 },
  chipRow: { gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1 },
  chipText: { fontSize: 13 },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingBottom: 8,
  },
  statsText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  listContent: {},
  centered: { alignItems: "center", justifyContent: "center", paddingTop: 60, gap: 12, paddingHorizontal: 20 },
  centeredText: { fontSize: 16, fontFamily: "Inter_500Medium", textAlign: "center" },
  centeredSub: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center" },
});
