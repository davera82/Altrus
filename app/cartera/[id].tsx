import React, { useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Platform,
  useColorScheme,
  Alert,
  FlatList,
} from "react-native";
import { useLocalSearchParams, useRouter, Stack } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Ionicons, Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Colors from "@/constants/colors";
import { apiRequest } from "@/lib/query-client";
import { useFondos } from "@/lib/fondos-context";
import PieChart from "@/components/PieChart";
import { formatRent } from "@/lib/fondos-data";
import { generatePortfolioReportHTML } from "@/lib/portfolio-report";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

interface EnrichedHolding {
  id: string;
  portfolioId: string;
  foRun: number;
  serie: string;
  purchaseDate: string;
  amountInvested: string;
  notes: string | null;
  nombre: string;
  agf: string;
  categoria: string;
  moneda: string;
  rentMtd: number | null;
  rent3m: number | null;
  rent6m: number | null;
  rentYtd: number | null;
  rentNominal1a: number | null;
  rentNominal3a: number | null;
  rentNominal5a: number | null;
  tac: number | null;
  srri: number | null;
  volatilidad: number | null;
  indRarPond: number | null;
}

interface PortfolioDetail {
  portfolio: { id: string; name: string; description: string | null; createdAt: string };
  holdings: EnrichedHolding[];
  metrics: {
    totalInvested: number;
    holdingsCount: number;
    consolidatedReturn1a: number | null;
    consolidatedVol: number | null;
    tacRange: { min: number; max: number } | null;
    srriRange: { min: number; max: number } | null;
    allocation: { rentaVariable: number; rentaFija: number; otros: number };
    currencyDistribution: { currency: string; amount: number; pct: number }[];
    weightedReturns: Record<string, number | null>;
  };
}

function fmtCurrency(val: number): string {
  return val.toLocaleString("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
}

function fmtPct(val: number | null): string {
  if (val == null) return "—";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}%`;
}

export default function PortfolioDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isWeb = Platform.OS === "web";
  const { fondosAgrupados } = useFondos();

  const [showAddFund, setShowAddFund] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFoRun, setSelectedFoRun] = useState<number | null>(null);
  const [selectedSerie, setSelectedSerie] = useState<string>("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [amount, setAmount] = useState("");
  const [addStep, setAddStep] = useState<"search" | "details">("search");

  const { data, isLoading, refetch } = useQuery<PortfolioDetail>({
    queryKey: ["/api/portfolios", id],
    staleTime: 1000 * 15,
    enabled: !!id,
  });

  const addHoldingMutation = useMutation({
    mutationFn: async (body: { foRun: number; serie: string; purchaseDate: string; amountInvested: number }) => {
      const res = await apiRequest("POST", `/api/portfolios/${id}/holdings`, body);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios"] });
      resetAddForm();
    },
  });

  const removeHoldingMutation = useMutation({
    mutationFn: async (holdingId: string) => {
      await apiRequest("DELETE", `/api/portfolios/${id}/holdings/${holdingId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios"] });
    },
  });

  const resetAddForm = useCallback(() => {
    setShowAddFund(false);
    setSearchQuery("");
    setSelectedFoRun(null);
    setSelectedSerie("");
    setPurchaseDate("");
    setAmount("");
    setAddStep("search");
  }, []);

  const filteredFunds = useMemo(() => {
    if (!searchQuery.trim()) return fondosAgrupados.slice(0, 20);
    const q = searchQuery.toLowerCase();
    return fondosAgrupados.filter(
      (f) => f.nombre.toLowerCase().includes(q) || f.agf.toLowerCase().includes(q)
    ).slice(0, 20);
  }, [fondosAgrupados, searchQuery]);

  const selectedFund = useMemo(() => {
    if (!selectedFoRun) return null;
    return fondosAgrupados.find((f) => f.foRun === selectedFoRun) ?? null;
  }, [fondosAgrupados, selectedFoRun]);

  const handleRemoveHolding = useCallback((holdingId: string, nombre: string) => {
    if (Platform.OS === "web") {
      if (confirm(`¿Remover "${nombre}" de la cartera?`)) removeHoldingMutation.mutate(holdingId);
    } else {
      Alert.alert("Remover Fondo", `¿Remover "${nombre}"?`, [
        { text: "Cancelar", style: "cancel" },
        { text: "Remover", style: "destructive", onPress: () => removeHoldingMutation.mutate(holdingId) },
      ]);
    }
  }, [removeHoldingMutation]);

  const handleAddFund = useCallback(() => {
    if (!selectedFoRun || !selectedSerie || !purchaseDate || !amount) return;
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(purchaseDate)) {
      Alert.alert("Formato de fecha", "Use el formato AAAA-MM-DD");
      return;
    }
    addHoldingMutation.mutate({
      foRun: selectedFoRun,
      serie: selectedSerie,
      purchaseDate,
      amountInvested: parseFloat(amount),
    });
  }, [selectedFoRun, selectedSerie, purchaseDate, amount, addHoldingMutation]);

  const handleExportPDF = useCallback(async () => {
    if (!data) return;
    try {
      const html = generatePortfolioReportHTML(data);
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: `Informe ${data.portfolio.name}` });
      } else {
        Alert.alert("PDF Generado", `Archivo guardado en: ${uri}`);
      }
    } catch (err: any) {
      Alert.alert("Error", "No se pudo generar el informe PDF.");
    }
  }, [data]);

  if (isLoading || !data) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator size="large" color={Colors.emerald} style={{ marginTop: 100 }} />
      </View>
    );
  }

  const { portfolio, holdings, metrics } = data;

  const allocationSlices = [
    { label: "Renta Variable", value: metrics.allocation.rentaVariable * 100, pct: Math.round(metrics.allocation.rentaVariable * 100) },
    { label: "Renta Fija", value: metrics.allocation.rentaFija * 100, pct: Math.round(metrics.allocation.rentaFija * 100) },
    { label: "Otros", value: metrics.allocation.otros * 100, pct: Math.round(metrics.allocation.otros * 100) },
  ].filter((s) => s.value > 0);

  const currencySlices = metrics.currencyDistribution.map((c) => ({
    label: c.currency, value: c.amount, pct: c.pct,
  }));

  const returnPeriods = [
    { key: "rentMtd", label: "MTD" },
    { key: "rent3m", label: "3M" },
    { key: "rent6m", label: "6M" },
    { key: "rentYtd", label: "YTD" },
    { key: "rentNominal1a", label: "1 Año" },
    { key: "rentNominal3a", label: "3 Años" },
    { key: "rentNominal5a", label: "5 Años" },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={[styles.header, { backgroundColor: colors.headerBg, paddingTop: isWeb ? 67 : insets.top + 8 }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle} numberOfLines={1}>{portfolio.name}</Text>
            {portfolio.description ? (
              <Text style={styles.headerSub} numberOfLines={1}>{portfolio.description}</Text>
            ) : null}
          </View>
          <TouchableOpacity onPress={handleExportPDF} style={styles.pdfBtn}>
            <Ionicons name="document-text-outline" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: isWeb ? 34 : insets.bottom + 20 }]}>
        <View style={[styles.metricsRow]}>
          <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Total Invertido</Text>
            <Text style={[styles.metricValue, { color: colors.text }]}>{fmtCurrency(metrics.totalInvested)}</Text>
          </View>
          <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Rent. 1 Año</Text>
            <Text style={[styles.metricValue, { color: metrics.consolidatedReturn1a != null ? (metrics.consolidatedReturn1a >= 0 ? colors.positive : colors.negative) : colors.text }]}>
              {fmtPct(metrics.consolidatedReturn1a)}
            </Text>
          </View>
          <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Fondos</Text>
            <Text style={[styles.metricValue, { color: colors.text }]}>{metrics.holdingsCount}</Text>
          </View>
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Feather name="bar-chart-2" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Rentabilidad Consolidada</Text>
          </View>
          <View style={styles.returnsGrid}>
            {returnPeriods.map((p) => {
              const val = metrics.weightedReturns[p.key];
              return (
                <View key={p.key} style={[styles.returnCell, { borderColor: colors.separator }]}>
                  <Text style={[styles.returnLabel, { color: colors.textSecondary }]}>{p.label}</Text>
                  <Text style={[styles.returnValue, { color: val != null ? (val >= 0 ? colors.positive : colors.negative) : colors.textTertiary }]}>
                    {fmtPct(val)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Feather name="shield" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Indicadores de Riesgo</Text>
          </View>
          <View style={styles.riskGrid}>
            <View style={styles.riskItem}>
              <Text style={[styles.riskLabel, { color: colors.textSecondary }]}>Volatilidad</Text>
              <Text style={[styles.riskValue, { color: colors.text }]}>
                {metrics.consolidatedVol != null ? `${metrics.consolidatedVol.toFixed(2)}%` : "—"}
              </Text>
            </View>
            <View style={styles.riskItem}>
              <Text style={[styles.riskLabel, { color: colors.textSecondary }]}>TAC</Text>
              <Text style={[styles.riskValue, { color: colors.text }]}>
                {metrics.tacRange ? `${metrics.tacRange.min.toFixed(2)}% – ${metrics.tacRange.max.toFixed(2)}%` : "—"}
              </Text>
            </View>
            <View style={styles.riskItem}>
              <Text style={[styles.riskLabel, { color: colors.textSecondary }]}>SRRI</Text>
              <Text style={[styles.riskValue, { color: colors.text }]}>
                {metrics.srriRange ? `${metrics.srriRange.min}/7 – ${metrics.srriRange.max}/7` : "—"}
              </Text>
            </View>
          </View>
        </View>

        {(allocationSlices.length > 0 || currencySlices.length > 0) && (
          <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.sectionHeader}>
              <Feather name="pie-chart" size={18} color={Colors.emerald} />
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Distribución</Text>
            </View>
            <View style={styles.chartsRow}>
              {allocationSlices.length > 0 && (
                <View style={styles.chartWrap}>
                  <Text style={[styles.chartLabel, { color: colors.textSecondary }]}>Tipo Activo</Text>
                  <PieChart data={allocationSlices} size={100} isDark={isDark} compact />
                </View>
              )}
              {currencySlices.length > 0 && (
                <View style={styles.chartWrap}>
                  <Text style={[styles.chartLabel, { color: colors.textSecondary }]}>Moneda</Text>
                  <PieChart data={currencySlices} size={100} isDark={isDark} compact colors={["#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6"]} />
                </View>
              )}
            </View>
          </View>
        )}

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Feather name="list" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Fondos ({holdings.length})</Text>
            <TouchableOpacity onPress={() => setShowAddFund(true)} style={styles.addBtn}>
              <Ionicons name="add-circle" size={24} color={Colors.emerald} />
            </TouchableOpacity>
          </View>

          {holdings.length === 0 ? (
            <View style={styles.emptyHoldings}>
              <Ionicons name="folder-open-outline" size={36} color={colors.textTertiary} />
              <Text style={[styles.emptyHText, { color: colors.textSecondary }]}>Sin fondos aún</Text>
              <Text style={[styles.emptyHSub, { color: colors.textTertiary }]}>Agregue fondos a esta cartera</Text>
            </View>
          ) : (
            holdings.map((h) => (
              <View key={h.id} style={[styles.holdingCard, { borderColor: colors.separator }]}>
                <View style={styles.holdingHeader}>
                  <View style={styles.holdingInfo}>
                    <Text style={[styles.holdingName, { color: colors.text }]} numberOfLines={1}>{h.nombre}</Text>
                    <Text style={[styles.holdingMeta, { color: colors.textSecondary }]}>
                      {h.agf} · Serie {h.serie} · {new Date(h.purchaseDate).toLocaleDateString("es-CL")}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleRemoveHolding(h.id, h.nombre)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Ionicons name="close-circle-outline" size={20} color={colors.textTertiary} />
                  </TouchableOpacity>
                </View>
                <View style={styles.holdingStats}>
                  <View style={styles.holdingStat}>
                    <Text style={[styles.holdingStatLabel, { color: colors.textTertiary }]}>Monto</Text>
                    <Text style={[styles.holdingStatVal, { color: colors.text }]}>{fmtCurrency(parseFloat(h.amountInvested))}</Text>
                  </View>
                  <View style={styles.holdingStat}>
                    <Text style={[styles.holdingStatLabel, { color: colors.textTertiary }]}>1 Año</Text>
                    <Text style={[styles.holdingStatVal, { color: h.rentNominal1a != null ? (h.rentNominal1a >= 0 ? colors.positive : colors.negative) : colors.textTertiary }]}>
                      {fmtPct(h.rentNominal1a)}
                    </Text>
                  </View>
                  <View style={styles.holdingStat}>
                    <Text style={[styles.holdingStatLabel, { color: colors.textTertiary }]}>TAC</Text>
                    <Text style={[styles.holdingStatVal, { color: colors.warning }]}>{h.tac != null ? `${h.tac.toFixed(2)}%` : "—"}</Text>
                  </View>
                  <View style={styles.holdingStat}>
                    <Text style={[styles.holdingStatLabel, { color: colors.textTertiary }]}>SRRI</Text>
                    <Text style={[styles.holdingStatVal, { color: colors.text }]}>{h.srri != null ? `${h.srri}/7` : "—"}</Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>

        <TouchableOpacity
          style={styles.exportBtn}
          onPress={handleExportPDF}
          activeOpacity={0.8}
        >
          <Ionicons name="download-outline" size={20} color="#FFF" />
          <Text style={styles.exportBtnText}>Generar Informe PDF</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={showAddFund} transparent animationType="slide" onRequestClose={resetAddForm}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.cardBorder, maxHeight: "80%" }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {addStep === "search" ? "Seleccionar Fondo" : "Detalles de Inversión"}
              </Text>
              <TouchableOpacity onPress={resetAddForm}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {addStep === "search" ? (
              <>
                <TextInput
                  style={[styles.searchInput, { backgroundColor: colors.searchBg, borderColor: colors.searchBorder, color: colors.text }]}
                  placeholder="Buscar fondo por nombre o AGF..."
                  placeholderTextColor={colors.textTertiary}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  autoFocus
                />
                <FlatList
                  data={filteredFunds}
                  keyExtractor={(item) => String(item.foRun)}
                  style={{ maxHeight: 350 }}
                  scrollEnabled={!!filteredFunds.length}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={[styles.fundItem, { borderColor: colors.separator }]}
                      onPress={() => {
                        setSelectedFoRun(item.foRun);
                        if (item.series.length === 1) setSelectedSerie(item.series[0].serie);
                        setAddStep("details");
                      }}
                    >
                      <Text style={[styles.fundItemName, { color: colors.text }]} numberOfLines={1}>{item.nombre}</Text>
                      <Text style={[styles.fundItemMeta, { color: colors.textSecondary }]}>
                        {item.agf} · {item.categoria} · {item.seriesCount} serie{item.seriesCount !== 1 ? "s" : ""}
                      </Text>
                    </TouchableOpacity>
                  )}
                  ListEmptyComponent={
                    <Text style={[styles.emptySearch, { color: colors.textTertiary }]}>Sin resultados</Text>
                  }
                />
              </>
            ) : (
              <ScrollView>
                <Text style={[styles.detailFundName, { color: colors.text }]}>{selectedFund?.nombre}</Text>
                <Text style={[styles.detailFundMeta, { color: colors.textSecondary }]}>{selectedFund?.agf}</Text>

                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Serie</Text>
                <View style={styles.seriesChips}>
                  {selectedFund?.series.map((s) => (
                    <TouchableOpacity
                      key={s.serie}
                      style={[
                        styles.serieChip,
                        { backgroundColor: selectedSerie === s.serie ? Colors.emerald : colors.chipBg },
                      ]}
                      onPress={() => setSelectedSerie(s.serie)}
                    >
                      <Text style={[styles.serieChipText, { color: selectedSerie === s.serie ? "#FFF" : colors.chipText }]}>
                        {s.serie}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Fecha de Compra</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.searchBg, borderColor: colors.searchBorder, color: colors.text }]}
                  placeholder="AAAA-MM-DD"
                  placeholderTextColor={colors.textTertiary}
                  value={purchaseDate}
                  onChangeText={setPurchaseDate}
                  keyboardType="numbers-and-punctuation"
                />

                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Monto Invertido (CLP)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.searchBg, borderColor: colors.searchBorder, color: colors.text }]}
                  placeholder="1000000"
                  placeholderTextColor={colors.textTertiary}
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="numeric"
                />

                <View style={styles.addActions}>
                  <TouchableOpacity
                    style={[styles.modalBtn, { backgroundColor: colors.searchBg }]}
                    onPress={() => setAddStep("search")}
                  >
                    <Text style={[styles.modalBtnText, { color: colors.textSecondary }]}>Atrás</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.modalBtn,
                      { backgroundColor: Colors.emerald, opacity: selectedSerie && purchaseDate && amount ? 1 : 0.5 },
                    ]}
                    onPress={handleAddFund}
                    disabled={!selectedSerie || !purchaseDate || !amount || addHoldingMutation.isPending}
                  >
                    {addHoldingMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Text style={[styles.modalBtnText, { color: "#FFF" }]}>Agregar</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 16 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  backBtn: { padding: 4 },
  headerTitleWrap: { flex: 1 },
  headerTitle: { fontSize: 22, fontFamily: "Inter_700Bold", color: "#FFFFFF" },
  headerSub: { fontSize: 13, fontFamily: "Inter_400Regular", color: "#94A3B8", marginTop: 2 },
  pdfBtn: { padding: 8, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.12)" },
  scroll: { padding: 16, gap: 16 },
  metricsRow: { flexDirection: "row", gap: 10 },
  metricCard: {
    flex: 1, borderRadius: 14, borderWidth: 1, padding: 14, alignItems: "center",
  },
  metricLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  metricValue: { fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 4 },
  section: { borderRadius: 16, borderWidth: 1, padding: 16, overflow: "hidden" },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", flex: 1 },
  returnsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  returnCell: {
    width: "30%" as any, borderWidth: 1, borderRadius: 10, padding: 10, alignItems: "center",
  },
  returnLabel: { fontSize: 11, fontFamily: "Inter_500Medium" },
  returnValue: { fontSize: 14, fontFamily: "Inter_700Bold", marginTop: 4 },
  riskGrid: { flexDirection: "row", gap: 12 },
  riskItem: { flex: 1, alignItems: "center" },
  riskLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  riskValue: { fontSize: 14, fontFamily: "Inter_600SemiBold", marginTop: 4 },
  chartsRow: { flexDirection: "row", gap: 16, justifyContent: "space-around" },
  chartWrap: { alignItems: "center" },
  chartLabel: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: 8 },
  addBtn: { padding: 4 },
  holdingCard: { borderTopWidth: 1, paddingVertical: 12 },
  holdingHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  holdingInfo: { flex: 1 },
  holdingName: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  holdingMeta: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  holdingStats: { flexDirection: "row", marginTop: 8, gap: 12 },
  holdingStat: { flex: 1 },
  holdingStatLabel: { fontSize: 10, fontFamily: "Inter_400Regular" },
  holdingStatVal: { fontSize: 13, fontFamily: "Inter_600SemiBold", marginTop: 2 },
  emptyHoldings: { alignItems: "center", paddingVertical: 24 },
  emptyHText: { fontSize: 15, fontFamily: "Inter_500Medium", marginTop: 8 },
  emptyHSub: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 4 },
  exportBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: Colors.emerald, borderRadius: 14, paddingVertical: 16, marginTop: 4,
  },
  exportBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#FFFFFF" },
  modalOverlay: {
    flex: 1, backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 20, borderWidth: 1, borderBottomWidth: 0,
  },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  searchInput: {
    borderWidth: 1, borderRadius: 12, padding: 14,
    fontSize: 15, fontFamily: "Inter_400Regular", marginBottom: 12,
  },
  fundItem: { borderBottomWidth: 1, paddingVertical: 12 },
  fundItemName: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  fundItemMeta: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  emptySearch: { textAlign: "center", paddingVertical: 20, fontSize: 14, fontFamily: "Inter_400Regular" },
  detailFundName: { fontSize: 16, fontFamily: "Inter_700Bold" },
  detailFundMeta: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2, marginBottom: 16 },
  fieldLabel: { fontSize: 13, fontFamily: "Inter_500Medium", marginBottom: 6, marginTop: 12 },
  seriesChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  serieChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  serieChipText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  input: {
    borderWidth: 1, borderRadius: 12, padding: 14,
    fontSize: 15, fontFamily: "Inter_400Regular",
  },
  addActions: { flexDirection: "row", gap: 12, marginTop: 20 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  modalBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
