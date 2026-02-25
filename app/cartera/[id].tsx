import React, { useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  TextInput,
  Modal,
  ActivityIndicator,
  Platform,
  useColorScheme,
  Alert,
  FlatList,
  RefreshControl,
} from "react-native";
import { useLocalSearchParams, useRouter, Stack } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Ionicons, Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Colors from "@/constants/colors";
import { apiRequest } from "@/lib/query-client";
import { useFondos } from "@/lib/fondos-context";
import { getSrriColor, getSrriLabel } from "@/lib/fondos-data";
import PieChart from "@/components/PieChart";
import LineChart from "@/components/LineChart";
import CalendarPicker from "@/components/CalendarPicker";
import { generatePortfolioReportHTML } from "@/lib/portfolio-report";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

interface TWRData {
  available: boolean;
  currentCuota?: number;
  returns?: Record<string, number | null>;
  portfolioVolatility?: number | null;
  dataPoints?: number;
  lastDataDate?: string | null;
  chartValues?: { date: string; cuota: number }[];
}

interface PortfolioDetail {
  portfolio: { id: string; name: string; description: string | null; createdAt: string; inceptionDate: string | null; currency: string };
  holdings: any[];
  twr: TWRData;
  metrics: {
    totalInvested: number;
    totalInvestedCLP: number;
    patrimonioActualizado: number | null;
    holdingsCount: number;
    sinceInceptionReturn: number | null;
    sinceInceptionReturnCLP: number | null;
    portfolioAgeDays: number;
    oldestPurchaseDate: string | null;
    consolidatedVol: number | null;
    consolidatedRar: number | null;
    weightedTac: number | null;
    weightedSrri: number | null;
    allocation: { rentaVariable: number; rentaFija: number; otros: number };
    currencyDistribution: { currency: string; amount: number; pct: number }[];
    categoryDistribution: { label: string; value: number; pct: number }[];
    agfDistribution: { label: string; value: number; pct: number }[];
    srriDistribution: { label: string; value: number; pct: number }[];
    instrumentDistribution: { label: string; value: number; pct: number }[];
    riskDistribution: { label: string; value: number; pct: number }[];
    paisDistribution: { label: string; value: number; pct: number }[];
    consolidatedTopHoldings: { nombre: string; pct: number }[];
    weightedReturns: Record<string, number | null>;
    weightedReturnsCLP: Record<string, number | null> | null;
    applicableReturnPeriods: { key: string; label: string }[];
    dolarObservado: number | null;
    hasMixedCurrencies: boolean;
    fxEffectYtd: number | null;
  };
}

function SrriGauge({ value, isDark }: { value: number | null; isDark: boolean }) {
  const clrs = isDark ? Colors.dark : Colors.light;
  const segments = [1, 2, 3, 4, 5, 6, 7];
  const segmentColors = [
    "#10B981", "#34D399", "#A3E635",
    "#FBBF24", "#FB923C", "#F87171", "#DC2626",
  ];
  return (
    <View style={gaugeStyles.container}>
      <View style={gaugeStyles.barRow}>
        {segments.map((seg, idx) => {
          const isActive = value !== null && seg <= value;
          const isCurrent = value !== null && seg === value;
          return (
            <View key={seg} style={gaugeStyles.segmentWrapper}>
              <View
                style={[
                  gaugeStyles.segment,
                  {
                    backgroundColor: isActive ? segmentColors[idx] : (isDark ? "#1E3050" : "#E2E8F0"),
                    borderWidth: isCurrent ? 2 : 0,
                    borderColor: isCurrent ? "#FFFFFF" : "transparent",
                    height: isCurrent ? 28 : 20,
                  },
                ]}
              />
              <Text
                style={[
                  gaugeStyles.segLabel,
                  {
                    color: isCurrent ? segmentColors[idx] : clrs.textTertiary,
                    fontWeight: isCurrent ? "700" : "400",
                    fontSize: isCurrent ? 12 : 10,
                  },
                ]}
              >
                {seg}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={gaugeStyles.labelRow}>
        <Text style={[gaugeStyles.endLabel, { color: clrs.positive }]}>Menor riesgo</Text>
        <Text style={[gaugeStyles.endLabel, { color: clrs.negative }]}>Mayor riesgo</Text>
      </View>
    </View>
  );
}

const gaugeStyles = StyleSheet.create({
  container: { marginTop: 4, marginBottom: 8 },
  barRow: { flexDirection: "row", gap: 4, alignItems: "flex-end" },
  segmentWrapper: { flex: 1, alignItems: "center" },
  segment: { width: "100%", borderRadius: 4 },
  segLabel: { marginTop: 4 },
  labelRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  endLabel: { fontSize: 10 },
});

function getReturnPeriodRange(key: string, inceptionDate: string | null): string {
  const now = new Date();
  const fmtD = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(2)}`;
  const endStr = fmtD(now);
  let start: Date;
  switch (key) {
    case "mtd":
      start = new Date(now.getFullYear(), now.getMonth(), 0);
      break;
    case "m3":
      start = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());
      break;
    case "m6":
      start = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate());
      break;
    case "ytd":
      start = new Date(now.getFullYear() - 1, 11, 31);
      break;
    case "y1":
      start = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
      break;
    case "sinceInception":
      if (inceptionDate) {
        start = new Date(inceptionDate + "T12:00:00");
      } else {
        return "";
      }
      break;
    default:
      return "";
  }
  return `${fmtD(start)} - ${endStr}`;
}

function fmtCurrency(val: number): string {
  if (val == null || !isFinite(val) || isNaN(val)) return "$0";
  const sign = val < 0 ? "-" : "";
  const abs = Math.abs(Math.round(val));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}$${formatted}`;
}

function fmtPct(val: number | null): string {
  if (val == null || !isFinite(val) || isNaN(val)) return "—";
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
  const [showCLP, setShowCLP] = useState(false);
  const [customFrom, setCustomFrom] = useState(() => `${new Date().getFullYear()}-01-01`);
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().split("T")[0]);
  const [customReturns, setCustomReturns] = useState<any>(null);
  const [customLoading, setCustomLoading] = useState(false);

  const [showAdminMenu, setShowAdminMenu] = useState(false);

  const [showEditPortfolio, setShowEditPortfolio] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editCurrency, setEditCurrency] = useState("CLP");

  const [showRedeemModal, setShowRedeemModal] = useState(false);
  const [redeemHoldingId, setRedeemHoldingId] = useState<string>("");
  const [redeemAmount, setRedeemAmount] = useState("");
  const [redeemDate, setRedeemDate] = useState("");
  const [redeemHolding, setRedeemHolding] = useState<any>(null);
  const [redeemError, setRedeemError] = useState("");
  const [isPartialRedeem, setIsPartialRedeem] = useState(false);
  const [processingMsg, setProcessingMsg] = useState("");

  const [txFrom, setTxFrom] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    return d.toISOString().split("T")[0];
  });
  const [txTo, setTxTo] = useState(() => new Date().toISOString().split("T")[0]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [txLoading, setTxLoading] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery<PortfolioDetail>({
    queryKey: ["/api/portfolios", id],
    staleTime: 1000 * 15,
    enabled: !!id,
    retry: 2,
  });

  const twrData = data?.twr;
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await refetch(); } finally { setRefreshing(false); }
  }, [refetch]);

  const addHoldingMutation = useMutation({
    mutationFn: async (body: { foRun: number; serie: string; purchaseDate: string; amountInvested: number }) => {
      const res = await apiRequest("POST", `/api/portfolios/${id}/holdings`, body);
      return res.json();
    },
    onMutate: () => {
      setProcessingMsg("Procesando operación de Compra y actualizando métricas de la cartera...");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios"] });
      setShowAdminMenu(false);
      resetAddForm();
    },
    onSettled: () => {
      setTimeout(() => setProcessingMsg(""), 1500);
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

  const editPortfolioMutation = useMutation({
    mutationFn: async (body: { name?: string; description?: string; inceptionDate?: string; currency?: string }) => {
      const res = await apiRequest("PUT", `/api/portfolios/${id}`, body);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios"] });
      setShowEditPortfolio(false);
    },
  });

  const redeemMutation = useMutation({
    mutationFn: async (body: { holdingId: string; amount: number; date: string }) => {
      const res = await apiRequest("POST", `/api/portfolios/${id}/holdings/${body.holdingId}/redeem`, {
        amount: body.amount,
        date: body.date,
      });
      return res.json();
    },
    onMutate: () => {
      setProcessingMsg("Procesando operación de Venta y actualizando métricas de la cartera...");
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/portfolios"] });
      setShowRedeemModal(false);
      setShowAdminMenu(false);
      setRedeemHoldingId("");
      setRedeemAmount("");
      setRedeemDate("");
      setRedeemHolding(null);
      setIsPartialRedeem(false);
      Alert.alert(
        "Rescate Exitoso",
        result.fullRedemption
          ? `Se rescataron ${fmtCurrency(result.redeemed)} (rescate total).`
          : `Se rescataron ${fmtCurrency(result.redeemed)}. Remanente: ${fmtCurrency(result.remaining)}.`
      );
    },
    onSettled: () => {
      setTimeout(() => setProcessingMsg(""), 1500);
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
    addHoldingMutation.mutate({
      foRun: selectedFoRun,
      serie: selectedSerie,
      purchaseDate,
      amountInvested: parseFloat(amount),
    });
  }, [selectedFoRun, selectedSerie, purchaseDate, amount, addHoldingMutation]);

  const handleCustomReturns = useCallback(async () => {
    if (!customFrom || !customTo || !id) return;
    setCustomLoading(true);
    try {
      const res = await apiRequest("POST", "/api/portfolio-custom-returns", {
        portfolioId: id,
        fromDate: customFrom,
        toDate: customTo,
      });
      const result = await res.json();
      setCustomReturns(result);
    } catch {
      Alert.alert("Error", "No se pudieron calcular las rentabilidades para el período.");
    } finally {
      setCustomLoading(false);
    }
  }, [customFrom, customTo, id]);

  const handleExportPDF = useCallback(async () => {
    if (!data) return;
    try {
      const reportData = {
        ...data,
        metrics: {
          ...data.metrics,
          fxEffectYtd: data.metrics.fxEffectYtd ?? null,
          srriDistribution: data.metrics.srriDistribution ?? [],
          twr: twrData?.available ? {
            available: true,
            currentCuota: twrData.currentCuota ?? null,
            returns: twrData.returns ?? {},
            portfolioVolatility: twrData.portfolioVolatility ?? null,
            dataPoints: twrData.dataPoints ?? 0,
          } : undefined,
        },
      };
      const html = generatePortfolioReportHTML(reportData);
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: `Informe ${data.portfolio.name}` });
      } else {
        Alert.alert("PDF Generado", `Archivo guardado en: ${uri}`);
      }
    } catch {
      Alert.alert("Error", "No se pudo generar el informe PDF.");
    }
  }, [data, twrData]);

  const handleOpenAdmin = useCallback(() => {
    setShowAdminMenu(true);
  }, []);

  const handleOpenEdit = useCallback(() => {
    if (!data) return;
    setShowAdminMenu(false);
    setEditName(data.portfolio.name);
    setEditDesc(data.portfolio.description || "");
    setEditDate(data.portfolio.inceptionDate || "");
    setEditCurrency(data.portfolio.currency || "CLP");
    setShowEditPortfolio(true);
  }, [data]);

  const handleSaveEdit = useCallback(() => {
    editPortfolioMutation.mutate({
      name: editName,
      description: editDesc || undefined,
      inceptionDate: editDate || undefined,
      currency: editCurrency,
    });
  }, [editName, editDesc, editDate, editCurrency, editPortfolioMutation]);

  const handleOpenAddFromAdmin = useCallback(() => {
    setShowAdminMenu(false);
    setShowAddFund(true);
  }, []);

  const handleOpenRedeemFromAdmin = useCallback(() => {
    setShowAdminMenu(false);
    setRedeemHolding(null);
    setRedeemHoldingId("");
    setRedeemAmount("");
    setRedeemError("");
    setRedeemDate(new Date().toISOString().split("T")[0]);
    setShowRedeemModal(true);
  }, []);

  const handleSelectRedeemHolding = useCallback((holding: any) => {
    setRedeemHolding(holding);
    setRedeemHoldingId(holding.id);
    setRedeemAmount("");
    setRedeemError("");
  }, []);

  const handleOpenRedeem = useCallback((holding: any) => {
    setRedeemHolding(holding);
    setRedeemHoldingId(holding.id);
    setRedeemAmount("");
    setRedeemError("");
    setRedeemDate(new Date().toISOString().split("T")[0]);
    setShowRedeemModal(true);
  }, []);

  const redeemAvailable = useMemo(() => {
    if (!redeemHolding) return 0;
    return redeemHolding.marketValue != null
      ? redeemHolding.marketValue
      : parseFloat(redeemHolding.currentAmount || redeemHolding.amountInvested) || 0;
  }, [redeemHolding]);

  const redeemAmountValid = useMemo(() => {
    if (!redeemAmount) return true;
    const amt = parseFloat(redeemAmount);
    if (isNaN(amt) || amt <= 0) return false;
    return amt <= redeemAvailable + 0.01;
  }, [redeemAmount, redeemAvailable]);

  const handleRedeem = useCallback(() => {
    if (!redeemHoldingId || !redeemAmount || !redeemDate) return;
    const amt = parseFloat(redeemAmount);
    if (isNaN(amt) || amt <= 0) return;
    if (amt > redeemAvailable + 0.01) {
      setRedeemError("Monto excede el patrimonio disponible en este fondo");
      return;
    }
    setRedeemError("");
    redeemMutation.mutate({ holdingId: redeemHoldingId, amount: amt, date: redeemDate });
  }, [redeemHoldingId, redeemAmount, redeemDate, redeemAvailable, redeemMutation]);

  const handleFetchTransactions = useCallback(async () => {
    if (!txFrom || !txTo || !id) return;
    setTxLoading(true);
    try {
      const res = await apiRequest("GET", `/api/portfolios/${id}/transactions?from=${txFrom}&to=${txTo}`);
      const result = await res.json();
      setTransactions(result);
    } catch {
      Alert.alert("Error", "No se pudieron obtener las transacciones.");
    } finally {
      setTxLoading(false);
    }
  }, [txFrom, txTo, id]);

  if (isLoading && !data) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator size="large" color={Colors.emerald} style={{ marginTop: 100 }} />
      </View>
    );
  }

  if (isError || (!isLoading && !data)) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 32 }}>
          <Ionicons name="warning-outline" size={48} color={colors.textTertiary} />
          <Text style={{ color: colors.text, fontSize: 18, fontFamily: "Inter_600SemiBold", marginTop: 16, textAlign: "center" }}>
            No se pudo cargar la cartera
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 8, textAlign: "center" }}>
            {error?.message || "Ocurrió un error inesperado. Intenta nuevamente."}
          </Text>
          <TouchableOpacity
            onPress={() => refetch()}
            style={{ marginTop: 20, backgroundColor: Colors.emerald, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 }}
          >
            <Text style={{ color: "#FFF", fontFamily: "Inter_600SemiBold", fontSize: 14 }}>Reintentar</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 12 }}>
            <Text style={{ color: Colors.emerald, fontFamily: "Inter_500Medium", fontSize: 14 }}>Volver</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const { portfolio, holdings, metrics } = data;

  const twrReturnPeriods = [
    { key: "mtd", label: "MTD" },
    { key: "m3", label: "3M" },
    { key: "m6", label: "6M" },
    { key: "ytd", label: "YTD" },
    { key: "y1", label: "1A" },
    { key: "sinceInception", label: "Inicio" },
  ];
  const useTWR = twrData?.available && twrData.returns;
  const activeReturns = useTWR ? twrData.returns! : (showCLP && metrics.weightedReturnsCLP ? metrics.weightedReturnsCLP : metrics.weightedReturns);
  const activeReturnPeriods = useTWR ? twrReturnPeriods.filter(p => twrData.returns![p.key] != null) : metrics.applicableReturnPeriods;
  const activeInception = useTWR && twrData.returns!.sinceInception != null ? twrData.returns!.sinceInception : (showCLP && metrics.sinceInceptionReturnCLP != null ? metrics.sinceInceptionReturnCLP : metrics.sinceInceptionReturn);
  const realVolatility = twrData?.portfolioVolatility ?? metrics.consolidatedVol;

  const hasUSDFunds = metrics.currencyDistribution.some(c => c.currency === "USD");
  const allFundsUSD = metrics.currencyDistribution.length === 1 && metrics.currencyDistribution[0].currency === "USD";
  const hasCLPFunds = metrics.currencyDistribution.some(c => c.currency === "CLP");

  const sumsTo100 = (slices: { pct: number }[]) => {
    const total = slices.reduce((s, v) => s + v.pct, 0);
    return total >= 95 && total <= 105;
  };

  const allocationSlices = [
    { label: "Renta Variable", value: metrics.allocation.rentaVariable * 100, pct: Math.round(metrics.allocation.rentaVariable * 100) },
    { label: "Renta Fija", value: metrics.allocation.rentaFija * 100, pct: Math.round(metrics.allocation.rentaFija * 100) },
    { label: "Otros", value: metrics.allocation.otros * 100, pct: Math.round(metrics.allocation.otros * 100) },
  ].filter((s) => s.value > 0);

  const currencySlices = metrics.currencyDistribution.map((c) => ({
    label: c.currency, value: c.amount, pct: c.pct,
  }));

  const displayAmount = allFundsUSD ? metrics.totalInvested : (hasCLPFunds ? metrics.totalInvestedCLP : metrics.totalInvested);
  const displayCurrency = allFundsUSD ? "USD" : "CLP";

  const SectionCard = ({ icon, title, children, right }: { icon: string; title: string; children: React.ReactNode; right?: React.ReactNode }) => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
      <View style={styles.sectionHeader}>
        <Feather name={icon as any} size={18} color={Colors.emerald} />
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );

  const InfoRow = ({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) => (
    <View style={[styles.infoRow, { borderBottomColor: colors.separator }]}>
      <Text style={[styles.infoLabel, { color: colors.textSecondary }]} numberOfLines={1}>{label}</Text>
      <Text style={[styles.infoValue, { color: valueColor || colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{value}</Text>
    </View>
  );

  const HBar = ({ label, pct, color }: { label: string; pct: number; color: string }) => (
    <View style={styles.hbarRow}>
      <Text style={[styles.hbarLabel, { color: colors.textSecondary }]} numberOfLines={1}>{label}</Text>
      <View style={[styles.hbarTrack, { backgroundColor: isDark ? "#1E3050" : "#E2E8F0" }]}>
        <View style={[styles.hbarFill, { width: `${Math.min(pct, 100)}%`, backgroundColor: color }]} />
      </View>
      <Text style={[styles.hbarPct, { color: colors.text }]}>{pct.toFixed(1)}%</Text>
    </View>
  );

  const ALLOC_COLORS = ["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#06B6D4", "#84CC16"];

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
            <Text style={styles.headerSub}>
              {metrics.holdingsCount} fondo{metrics.holdingsCount !== 1 ? "s" : ""}
              {metrics.dolarObservado ? ` · USD ${metrics.dolarObservado.toFixed(0)}` : ""}
            </Text>
          </View>
          <TouchableOpacity onPress={handleOpenAdmin} style={styles.pdfBtn}>
            <Ionicons name="settings-outline" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleExportPDF} style={styles.pdfBtn}>
            <Ionicons name="document-text-outline" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: isWeb ? 34 : insets.bottom + 20 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.emerald} colors={[Colors.emerald]} />}
      >
        <SectionCard icon="file-text" title="Resumen de la Cartera">
          <InfoRow label="Nombre" value={portfolio.name} />
          {portfolio.inceptionDate && (
            <InfoRow label="Fecha de Inicio" value={new Date(portfolio.inceptionDate + "T12:00:00").toLocaleDateString("es-CL", { day: "2-digit", month: "long", year: "numeric" })} />
          )}
          <InfoRow label="Fondos Activos" value={String(metrics.holdingsCount)} />
          <InfoRow label={`Patrimonio al ${(() => { const dateStr = twrData?.lastDataDate; if (dateStr) { const d = new Date(dateStr + "T12:00:00"); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; } const d = new Date(); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; })()}`} value={fmtCurrency(metrics.patrimonioActualizado ?? displayAmount)} />
        </SectionCard>

        <SectionCard
          icon="bar-chart-2"
          title={`Rentabilidad Consolidada en ${displayCurrency}`}
        >
          <View style={styles.returnsGrid}>
            {activeReturnPeriods.map((p) => {
              const val = activeReturns[p.key];
              const dateRange = getReturnPeriodRange(p.key, portfolio.inceptionDate);
              return (
                <View key={p.key} style={[styles.returnCell, { borderColor: colors.separator }]}>
                  <Text style={[styles.returnLabel, { color: colors.textSecondary }]}>{p.label}</Text>
                  {dateRange ? <Text style={{ fontSize: 8, color: colors.textTertiary, marginTop: 1 }}>{dateRange}</Text> : null}
                  <Text style={[styles.returnValue, { color: val != null ? (val >= 0 ? colors.positive : colors.negative) : colors.textTertiary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                    {fmtPct(val)}
                  </Text>
                </View>
              );
            })}
          </View>
          {twrData?.available && twrData.currentCuota != null && (
            <View style={[styles.twrRow, { backgroundColor: isDark ? "rgba(16,185,129,0.06)" : "#F0FDF4", borderColor: isDark ? "rgba(16,185,129,0.2)" : "#D1FAE5" }]}>
              <View style={styles.fxYtdLeft}>
                <Feather name="activity" size={16} color={Colors.emerald} />
                <Text style={[styles.fxYtdLabel, { color: colors.textSecondary }]}>Valor Cuota</Text>
              </View>
              <Text style={[styles.fxYtdValue, { color: Colors.emerald }]}>
                {twrData.currentCuota.toFixed(2)}
              </Text>
            </View>
          )}
          {twrData?.available && twrData.dataPoints != null && (
            <Text style={[styles.twrNote, { color: colors.textTertiary, marginTop: 6 }]}>
              Basado en {twrData.dataPoints} observaciones diarias
            </Text>
          )}
        </SectionCard>

        {twrData?.available && twrData.chartValues && twrData.chartValues.length > 1 && (
          <SectionCard icon="activity" title="Evolución Valor Cuota">
            <LineChart
              data={twrData.chartValues}
              isDark={isDark}
              height={220}
              lineColor={Colors.emerald}
              baselineValue={100}
            />
            <Text style={[styles.twrNote, { color: colors.textTertiary, marginTop: 6 }]}>
              Valor cuota desde inicio (base 100). {twrData.dataPoints} observaciones diarias.
            </Text>
          </SectionCard>
        )}

        <SectionCard icon="calendar" title="Rentabilidad por Período Personalizado">
          <View style={styles.customDateRow}>
            <View style={styles.customDateField}>
              <Text style={[styles.customDateLabel, { color: colors.textSecondary }]}>Desde</Text>
              <CalendarPicker
                value={customFrom}
                onChange={setCustomFrom}
                placeholder="Seleccionar"
                minDate={metrics.oldestPurchaseDate || undefined}
                maxDate={customTo || new Date().toISOString().split("T")[0]}
              />
            </View>
            <View style={styles.customDateField}>
              <Text style={[styles.customDateLabel, { color: colors.textSecondary }]}>Hasta</Text>
              <CalendarPicker
                value={customTo}
                onChange={setCustomTo}
                placeholder="Seleccionar"
                minDate={customFrom}
                maxDate={twrData?.lastDataDate || new Date().toISOString().split("T")[0]}
              />
            </View>
            <TouchableOpacity
              style={[styles.customCalcBtn, { opacity: customFrom && customTo ? 1 : 0.5 }]}
              onPress={handleCustomReturns}
              disabled={!customFrom || !customTo || customLoading}
            >
              {customLoading ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Ionicons name="calculator-outline" size={20} color="#FFF" />
              )}
            </TouchableOpacity>
          </View>

          {customReturns && (
            <View style={{ marginTop: 16 }}>
              {customReturns.periodSummary && (
                <View style={[styles.customConsolidated, { backgroundColor: isDark ? "rgba(59,130,246,0.08)" : "#EFF6FF", borderColor: isDark ? "rgba(59,130,246,0.2)" : "#BFDBFE", marginBottom: 12 }]}>
                  <Text style={[styles.contribTitle, { color: colors.text, marginBottom: 8 }]}>Resumen del Período</Text>
                  <View style={styles.customConsRow}>
                    <Text style={[styles.customConsLabel, { color: colors.textSecondary }]}>Patrimonio Inicial</Text>
                    <Text style={[styles.customConsValue, { color: colors.text }]}>{fmtCurrency(customReturns.periodSummary.patrimonioInicial)}</Text>
                  </View>
                  <View style={styles.customConsRow}>
                    <Text style={[styles.customConsLabel, { color: colors.textSecondary }]}>Aportes</Text>
                    <Text style={[styles.customConsValue, { color: customReturns.periodSummary.flujosAportes > 0 ? colors.positive : colors.textTertiary }]}>
                      {customReturns.periodSummary.flujosAportes > 0 ? `+${fmtCurrency(customReturns.periodSummary.flujosAportes)}` : "—"}
                    </Text>
                  </View>
                  <View style={styles.customConsRow}>
                    <Text style={[styles.customConsLabel, { color: colors.textSecondary }]}>Rescates</Text>
                    <Text style={[styles.customConsValue, { color: customReturns.periodSummary.flujosRescates > 0 ? colors.negative : colors.textTertiary }]}>
                      {customReturns.periodSummary.flujosRescates > 0 ? `-${fmtCurrency(customReturns.periodSummary.flujosRescates)}` : "—"}
                    </Text>
                  </View>
                  <View style={[styles.customConsRow, { borderTopWidth: 1, borderTopColor: colors.separator, paddingTop: 8, marginTop: 4 }]}>
                    <Text style={[styles.customConsLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>Flujos Netos</Text>
                    <Text style={[styles.customConsValue, { color: customReturns.periodSummary.flujosNetos >= 0 ? colors.positive : colors.negative }]}>
                      {customReturns.periodSummary.flujosNetos >= 0 ? "+" : ""}{fmtCurrency(customReturns.periodSummary.flujosNetos)}
                    </Text>
                  </View>
                  <View style={styles.customConsRow}>
                    <Text style={[styles.customConsLabel, { color: colors.textSecondary }]}>Patrimonio Final</Text>
                    <Text style={[styles.customConsValue, { color: colors.text }]}>{fmtCurrency(customReturns.periodSummary.patrimonioFinal)}</Text>
                  </View>
                  {(customReturns.consolidated?.twrReturnPct ?? customReturns.periodSummary.rentabilidadNeta) != null && (
                    <View style={[styles.customConsRow, { borderTopWidth: 1, borderTopColor: colors.separator, paddingTop: 8, marginTop: 4 }]}>
                      <Text style={[styles.customConsLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>Rentabilidad Cartera</Text>
                      <Text style={[styles.customConsValue, { color: (customReturns.consolidated?.twrReturnPct ?? customReturns.periodSummary.rentabilidadNeta) >= 0 ? colors.positive : colors.negative, fontFamily: "Inter_700Bold" }]}>
                        {fmtPct(customReturns.consolidated?.twrReturnPct ?? customReturns.periodSummary.rentabilidadNeta)}
                      </Text>
                    </View>
                  )}
                  {customReturns.periodSummary.transacciones > 0 && (
                    <View style={styles.customConsRow}>
                      <Text style={[styles.customConsLabel, { color: colors.textSecondary }]}>Transacciones</Text>
                      <Text style={[styles.customConsValue, { color: colors.text }]}>{customReturns.periodSummary.transacciones}</Text>
                    </View>
                  )}
                </View>
              )}
              {customReturns.consolidated && (
                <View style={[styles.customConsolidated, { backgroundColor: isDark ? "rgba(16,185,129,0.08)" : "#F0FDF4", borderColor: isDark ? "rgba(16,185,129,0.2)" : "#D1FAE5" }]}>
                  <View style={styles.customConsRow}>
                    <Text style={[styles.customConsLabel, { color: colors.textSecondary }]}>Fondos con datos</Text>
                    <Text style={[styles.customConsValue, { color: colors.text }]}>
                      {customReturns.consolidated.holdingsWithData}/{customReturns.consolidated.totalHoldings}
                    </Text>
                  </View>
                </View>
              )}

              {(() => {
                const withData = customReturns.holdings?.filter((h: any) => h.returnPct != null) || [];
                if (withData.length === 0) return null;
                const maxAbsContrib = Math.max(...withData.map((h: any) => Math.abs(h.contribution || 0)), 0.01);
                return (
                  <View style={{ marginTop: 16 }}>
                    <Text style={[styles.contribTitle, { color: colors.text }]}>Análisis de Contribución</Text>
                    <View style={[styles.contribChartArea, { borderColor: colors.separator }]}>
                      {withData.map((h: any) => {
                        const localContrib = h.contributionAsset != null ? h.contributionAsset : h.contribution;
                        const fxContrib = h.fxContribution || 0;
                        const barMaxW = 55;
                        const localW = Math.abs(localContrib / maxAbsContrib) * barMaxW;
                        const fxW = Math.abs(fxContrib / maxAbsContrib) * barMaxW;
                        const isPos = h.contribution >= 0;
                        return (
                          <View key={h.holdingId} style={styles.contribBarRow}>
                            <TouchableOpacity onPress={() => router.push(`/fondo/${h.foRun}`)} style={styles.contribBarLabel}>
                              <Text style={[styles.contribBarName, { color: Colors.emerald }]} numberOfLines={2}>{h.nombre}</Text>
                            </TouchableOpacity>
                            <View style={styles.contribBarChart}>
                              <View style={styles.contribBarTrack}>
                                {h.moneda === "USD" && fxContrib !== 0 ? (
                                  <View style={{ flexDirection: "row", alignSelf: isPos ? "flex-start" : "flex-end" }}>
                                    <View style={[styles.contribBarSegment, {
                                      width: `${localW}%`,
                                      backgroundColor: localContrib >= 0 ? Colors.emerald : "#EF4444",
                                      borderTopLeftRadius: 4, borderBottomLeftRadius: 4,
                                    }]} />
                                    <View style={[styles.contribBarSegment, {
                                      width: `${fxW}%`,
                                      backgroundColor: fxContrib >= 0 ? "#3B82F6" : "#F97316",
                                      borderTopRightRadius: 4, borderBottomRightRadius: 4,
                                    }]} />
                                  </View>
                                ) : (
                                  <View style={[styles.contribBarSegment, {
                                    width: `${localW}%`,
                                    backgroundColor: isPos ? Colors.emerald : "#EF4444",
                                    borderRadius: 4,
                                    alignSelf: isPos ? "flex-start" : "flex-end",
                                  }]} />
                                )}
                              </View>
                            </View>
                            <Text style={[styles.contribBarValue, { color: isPos ? colors.positive : colors.negative }]}>
                              {h.contribution >= 0 ? "+" : ""}{h.contribution.toFixed(2)}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                    {(() => {
                      const hasFx = withData.some((h: any) => h.moneda === "USD" && h.fxContribution != null && h.fxContribution !== 0);
                      const fxTotal = customReturns.consolidated?.fxContribution;
                      const sumContrib = withData.reduce((s: number, h: any) => s + (h.contribution || 0), 0);
                      const totalReturn = customReturns.consolidated?.twrReturnPct ?? customReturns.consolidated?.returnPct;
                      if (!hasFx && fxTotal == null) return null;
                      return (
                        <View style={[styles.contribSummaryRow, { borderColor: colors.separator }]}>
                          {hasFx && (
                            <View style={styles.contribLegend}>
                              <View style={styles.contribLegendItem}>
                                <View style={[styles.contribLegendDot, { backgroundColor: Colors.emerald }]} />
                                <Text style={[styles.contribLegendText, { color: colors.textSecondary }]}>Local</Text>
                              </View>
                              <View style={styles.contribLegendItem}>
                                <View style={[styles.contribLegendDot, { backgroundColor: "#3B82F6" }]} />
                                <Text style={[styles.contribLegendText, { color: colors.textSecondary }]}>FX (+)</Text>
                              </View>
                              <View style={styles.contribLegendItem}>
                                <View style={[styles.contribLegendDot, { backgroundColor: "#F97316" }]} />
                                <Text style={[styles.contribLegendText, { color: colors.textSecondary }]}>FX (−)</Text>
                              </View>
                            </View>
                          )}
                          <View style={styles.contribFooterRow}>
                            <View style={styles.contribFooterItem}>
                              <Text style={[styles.contribFooterLabel, { color: colors.textSecondary }]}>Σ Contribuciones</Text>
                              <Text style={[styles.contribFooterVal, { color: sumContrib >= 0 ? colors.positive : colors.negative }]}>
                                {sumContrib >= 0 ? "+" : ""}{sumContrib.toFixed(2)}%
                              </Text>
                            </View>
                            {fxTotal != null && fxTotal !== 0 && (
                              <View style={styles.contribFooterItem}>
                                <Text style={[styles.contribFooterLabel, { color: colors.textSecondary }]}>Contribución FX</Text>
                                <Text style={[styles.contribFooterVal, { color: fxTotal >= 0 ? "#3B82F6" : "#F97316" }]}>
                                  {fxTotal >= 0 ? "+" : ""}{fxTotal.toFixed(2)}%
                                </Text>
                              </View>
                            )}
                            {totalReturn != null && (
                              <View style={styles.contribFooterItem}>
                                <Text style={[styles.contribFooterLabel, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>Rent. Total</Text>
                                <Text style={[styles.contribFooterVal, { color: totalReturn >= 0 ? colors.positive : colors.negative, fontFamily: "Inter_700Bold" }]}>
                                  {fmtPct(totalReturn)}
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>
                      );
                    })()}
                  </View>
                );
              })()}

              {customReturns.holdings?.length > 0 && (
                <View style={{ marginTop: 12 }}>
                  <Text style={[styles.contribTitle, { color: colors.text }]}>Rentabilidad por Fondo</Text>
                  {customReturns.holdings.map((h: any) => (
                    <View key={h.holdingId} style={[styles.customHoldingRow, { borderBottomColor: colors.separator }]}>
                      <View style={styles.customHoldingInfo}>
                        <Text style={[styles.customHoldingName, { color: colors.text }]} numberOfLines={1}>{h.nombre}</Text>
                        <Text style={[styles.customHoldingMeta, { color: colors.textSecondary }]}>
                          Serie {h.serie} · {h.moneda}
                          {h.startPrice != null && h.endPrice != null ? ` · ${h.startPrice.toFixed(2)} → ${h.endPrice.toFixed(2)}` : ""}
                        </Text>
                      </View>
                      <View style={styles.customHoldingReturns}>
                        <Text style={[styles.customHoldingPct, { color: h.returnPct != null ? (h.returnPct >= 0 ? colors.positive : colors.negative) : colors.textTertiary }]}>
                          {fmtPct(h.returnPct)}
                        </Text>
                        {h.returnCLP != null && h.moneda === "USD" && (
                          <Text style={[styles.customHoldingCLP, { color: h.returnCLP >= 0 ? colors.positive : colors.negative }]}>
                            CLP: {fmtPct(h.returnCLP)}
                          </Text>
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              )}

            </View>
          )}
        </SectionCard>

        <SectionCard icon="shield" title="Indicadores de Riesgo">
          <View style={styles.riskGrid}>
            <View style={styles.riskItem}>
              <Text style={[styles.riskLabel, { color: colors.textSecondary }]}>TAC Pond.</Text>
              <Text style={[styles.riskValue, { color: colors.warning }]}>
                {metrics.weightedTac != null ? `${metrics.weightedTac.toFixed(2)}%` : "—"}
              </Text>
            </View>
            <View style={styles.riskItem}>
              <Text style={[styles.riskLabel, { color: colors.textSecondary }]}>Vol. Real</Text>
              <Text style={[styles.riskValue, { color: colors.text }]}>
                {realVolatility != null ? `${realVolatility.toFixed(2)}%` : "—"}
              </Text>
            </View>
            <View style={styles.riskItem}>
              <Text style={[styles.riskLabel, { color: colors.textSecondary }]}>RAR Pond.</Text>
              <Text style={[styles.riskValue, { color: colors.text }]}>
                {metrics.consolidatedRar != null ? metrics.consolidatedRar.toFixed(2) : "—"}
              </Text>
            </View>
          </View>
          {metrics.weightedSrri != null && (
            <View style={{ marginTop: 16 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <View style={{ backgroundColor: getSrriColor(Math.round(metrics.weightedSrri), isDark) + "20", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}>
                  <Text style={{ color: getSrriColor(Math.round(metrics.weightedSrri), isDark), fontWeight: "700" as const, fontSize: 13 }}>
                    SRRI {Math.round(metrics.weightedSrri)}/7
                  </Text>
                </View>
                <Text style={{ color: getSrriColor(Math.round(metrics.weightedSrri), isDark), fontWeight: "600" as const, fontSize: 13 }}>
                  Riesgo {getSrriLabel(Math.round(metrics.weightedSrri))}
                </Text>
              </View>
              <SrriGauge value={Math.round(metrics.weightedSrri)} isDark={isDark} />
            </View>
          )}
        </SectionCard>

        <SectionCard icon="pie-chart" title="Composición del Portafolio">
          <View style={styles.chartsRow}>
            {metrics.categoryDistribution.length > 0 && sumsTo100(metrics.categoryDistribution) && (
              <View style={styles.chartWrap}>
                <Text style={[styles.chartLabel, { color: colors.textSecondary }]}>Tipo Activo</Text>
                <PieChart data={metrics.categoryDistribution} size={110} isDark={isDark} compact colors={ALLOC_COLORS} />
              </View>
            )}
            {currencySlices.length > 0 && sumsTo100(currencySlices) && (
              <View style={styles.chartWrap}>
                <Text style={[styles.chartLabel, { color: colors.textSecondary }]}>Monedas de los Fondos</Text>
                <PieChart data={currencySlices} size={110} isDark={isDark} compact colors={["#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6"]} />
              </View>
            )}
          </View>
          <View style={[styles.chartsRow, { marginTop: 16 }]}>
            {metrics.agfDistribution.length > 0 && sumsTo100(metrics.agfDistribution) && (
              <View style={styles.chartWrap}>
                <Text style={[styles.chartLabel, { color: colors.textSecondary }]}>AGF</Text>
                <PieChart data={metrics.agfDistribution} size={110} isDark={isDark} compact colors={ALLOC_COLORS} />
              </View>
            )}
          </View>

          {metrics.agfDistribution.length > 1 && (
            <View style={{ marginTop: 16 }}>
              <Text style={[styles.chartLabel, { color: colors.textSecondary, marginBottom: 8 }]}>Por Administradora (AGF)</Text>
              {metrics.agfDistribution.map((a, i) => (
                <HBar key={a.label} label={a.label} pct={a.pct} color={ALLOC_COLORS[i % ALLOC_COLORS.length]} />
              ))}
            </View>
          )}
        </SectionCard>

        {metrics.instrumentDistribution.length > 0 && sumsTo100(metrics.instrumentDistribution) && (
          <SectionCard icon="layers" title="Tipo de Instrumento">
            <PieChart data={metrics.instrumentDistribution} size={130} isDark={isDark} colors={ALLOC_COLORS} />
          </SectionCard>
        )}

        {metrics.riskDistribution.length > 0 && sumsTo100(metrics.riskDistribution) && (
          <SectionCard icon="alert-triangle" title="Clasificación de Riesgo">
            <PieChart
              data={metrics.riskDistribution}
              size={130}
              isDark={isDark}
              colors={["#10B981", "#34D399", "#3B82F6", "#60A5FA", "#F59E0B", "#EF4444", "#94A3B8"]}
            />
          </SectionCard>
        )}

        {metrics.paisDistribution && metrics.paisDistribution.length > 0 && sumsTo100(metrics.paisDistribution) && (
          <SectionCard icon="globe" title="País Emisor">
            <PieChart data={metrics.paisDistribution} size={130} isDark={isDark} colors={ALLOC_COLORS} />
            <View style={{ marginTop: 12 }}>
              {metrics.paisDistribution.map((p, i) => (
                <HBar key={p.label} label={p.label} pct={p.pct} color={ALLOC_COLORS[i % ALLOC_COLORS.length]} />
              ))}
            </View>
          </SectionCard>
        )}

        {metrics.consolidatedTopHoldings.length > 0 && (
          <SectionCard icon="target" title="Principales Instrumentos">
            {metrics.consolidatedTopHoldings.map((th, i) => (
              <View key={th.nombre} style={[styles.topHoldingRow, { borderBottomColor: colors.separator }]}>
                <View style={[styles.rankBadge, { backgroundColor: i < 3 ? Colors.emerald : (isDark ? "#243452" : "#E2E8F0") }]}>
                  <Text style={[styles.rankText, { color: i < 3 ? "#FFF" : colors.textSecondary }]}>{i + 1}</Text>
                </View>
                <Text style={[styles.topHoldingName, { color: colors.text }]} numberOfLines={1}>{th.nombre}</Text>
                <Text style={[styles.topHoldingPct, { color: colors.textSecondary }]}>{th.pct.toFixed(1)}%</Text>
              </View>
            ))}
          </SectionCard>
        )}

        <SectionCard icon="grid" title="Rentabilidad por Fondo">
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View>
              <View style={[styles.tableHeaderRow, { borderBottomColor: colors.separator }]}>
                <Text style={[styles.tableHeaderCell, styles.tableFundCol, { color: colors.textTertiary }]}>Fondo</Text>
                <Text style={[styles.tableHeaderCell, styles.tableSerieCol, { color: colors.textTertiary }]}>Serie</Text>
                <Text style={[styles.tableHeaderCell, styles.tableCol, { color: colors.textTertiary }]}>Moneda</Text>
                <Text style={[styles.tableHeaderCell, styles.tableColSm, { color: colors.textTertiary }]}>Peso %</Text>
                {metrics.applicableReturnPeriods.map((p) => (
                  <Text key={p.key} style={[styles.tableHeaderCell, styles.tableCol, { color: colors.textTertiary }]}>{p.label}</Text>
                ))}
                <Text style={[styles.tableHeaderCell, styles.tableCol, { color: colors.textTertiary }]}>TAC</Text>
                <Text style={[styles.tableHeaderCell, styles.tableCol, { color: colors.textTertiary }]}>SRRI</Text>
                <Text style={[styles.tableHeaderCell, styles.tableCol, { color: colors.textTertiary }]}>Vol</Text>
              </View>
              {holdings.map((h: any) => {
                return (
                  <View key={h.id} style={[styles.tableRow, { borderBottomColor: colors.separator }]}>
                    <TouchableOpacity onPress={() => router.push(`/fondo/${h.foRun}`)} style={styles.tableFundCol}>
                      <Text style={[styles.tableCell, { color: Colors.emerald }]} numberOfLines={1}>{h.nombre}</Text>
                    </TouchableOpacity>
                    <Text style={[styles.tableCell, styles.tableSerieCol, { color: colors.textSecondary }]}>{h.serie}</Text>
                    <Text style={[styles.tableCell, styles.tableCol, { color: colors.textSecondary }]}>{h.moneda}</Text>
                    <Text style={[styles.tableCell, styles.tableColSm, { color: colors.textSecondary }]}>
                      {h.weightPct != null ? `${h.weightPct.toFixed(1)}%` : "—"}
                    </Text>
                    {metrics.applicableReturnPeriods.map((p) => {
                      const val = h[p.key];
                      return (
                        <Text key={p.key} style={[styles.tableCell, styles.tableCol, { color: val != null ? (val >= 0 ? colors.positive : colors.negative) : colors.textTertiary }]}>
                          {fmtPct(val)}
                        </Text>
                      );
                    })}
                    <Text style={[styles.tableCell, styles.tableCol, { color: colors.warning }]}>{h.tac != null ? `${h.tac.toFixed(2)}%` : "—"}</Text>
                    <Text style={[styles.tableCell, styles.tableCol, { color: colors.text }]}>{h.srri != null ? `${h.srri}/7` : "—"}</Text>
                    <Text style={[styles.tableCell, styles.tableCol, { color: colors.text }]}>{h.volatilidad != null ? `${h.volatilidad.toFixed(1)}%` : "—"}</Text>
                  </View>
                );
              })}
              <View style={[styles.tableRow, { backgroundColor: isDark ? "rgba(16,185,129,0.08)" : "#F0FDF4", borderBottomColor: colors.separator }]}>
                <Text style={[styles.tableCell, styles.tableFundCol, { color: Colors.emerald, fontFamily: "Inter_700Bold" }]}>Cartera</Text>
                <Text style={[styles.tableCell, styles.tableSerieCol, { color: colors.textTertiary }]}>—</Text>
                <Text style={[styles.tableCell, styles.tableCol, { color: colors.textTertiary }]}>—</Text>
                <Text style={[styles.tableCell, styles.tableColSm, { color: Colors.emerald, fontFamily: "Inter_700Bold" }]}>100%</Text>
                {metrics.applicableReturnPeriods.map((p) => {
                  const twrKeyMap: Record<string, string> = { rentMtd: "mtd", rent3m: "m3", rent6m: "m6", rentYtd: "ytd", rentNominal1a: "y1", rentNominal3a: "y3", rentNominal5a: "y5" };
                  const twrKey = twrKeyMap[p.key];
                  const val = useTWR && twrKey ? (twrData.returns![twrKey] ?? null) : activeReturns[p.key];
                  return (
                    <Text key={p.key} style={[styles.tableCell, styles.tableCol, { color: val != null ? (val >= 0 ? colors.positive : colors.negative) : colors.textTertiary, fontFamily: "Inter_700Bold" }]}>
                      {fmtPct(val)}
                    </Text>
                  );
                })}
                <Text style={[styles.tableCell, styles.tableCol, { color: colors.warning, fontFamily: "Inter_700Bold" }]}>
                  {metrics.weightedTac != null ? `${metrics.weightedTac.toFixed(2)}%` : "—"}
                </Text>
                <Text style={[styles.tableCell, styles.tableCol, { color: colors.text }]}>—</Text>
                <Text style={[styles.tableCell, styles.tableCol, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
                  {realVolatility != null ? `${realVolatility.toFixed(1)}%` : "—"}
                </Text>
              </View>
            </View>
          </ScrollView>
        </SectionCard>

        <SectionCard
          icon="list"
          title={`Fondos (${holdings.length})`}
        >
          {holdings.length === 0 ? (
            <View style={styles.emptyHoldings}>
              <Ionicons name="folder-open-outline" size={36} color={colors.textTertiary} />
              <Text style={[styles.emptyHText, { color: colors.textSecondary }]}>Sin fondos aún</Text>
            </View>
          ) : (
            holdings.map((h: any) => (
              <View key={h.id} style={[styles.holdingCard, { borderColor: colors.separator }]}>
                <View style={styles.holdingHeader}>
                  <View style={styles.holdingInfo}>
                    <TouchableOpacity onPress={() => router.push(`/fondo/${h.foRun}`)}>
                      <Text style={[styles.holdingName, { color: Colors.emerald }]} numberOfLines={1}>{h.nombre}</Text>
                    </TouchableOpacity>
                    <Text style={[styles.holdingMeta, { color: colors.textSecondary }]} numberOfLines={2}>
                      {h.agf} · Serie {h.serie} · {h.moneda} · {new Date(h.purchaseDate).toLocaleDateString("es-CL")}
                    </Text>
                  </View>
                </View>
                <View style={styles.holdingStats}>
                  <View style={styles.holdingStat}>
                    <Text style={[styles.holdingStatLabel, { color: colors.textTertiary }]}>Monto ({h.moneda || "CLP"})</Text>
                    <Text style={[styles.holdingStatVal, { color: colors.text }]}>{fmtCurrency(parseFloat(h.currentAmount || h.amountInvested))}</Text>
                  </View>
                  <View style={styles.holdingStat}>
                    <Text style={[styles.holdingStatLabel, { color: colors.textTertiary }]}>Peso</Text>
                    <Text style={[styles.holdingStatVal, { color: colors.text }]}>{h.weightPct != null ? `${h.weightPct.toFixed(1)}%` : "—"}</Text>
                  </View>
                  <View style={styles.holdingStat}>
                    <Text style={[styles.holdingStatLabel, { color: colors.textTertiary }]}>
                      {h.applicableReturn ? `Rent. ${h.applicableReturn.label}` : "Rent."}
                    </Text>
                    <Text style={[styles.holdingStatVal, { color: h.applicableReturn?.value != null ? (h.applicableReturn.value >= 0 ? colors.positive : colors.negative) : colors.textTertiary }]}>
                      {h.applicableReturn ? fmtPct(h.applicableReturn.value) : "—"}
                    </Text>
                  </View>
                  <View style={styles.holdingStat}>
                    <Text style={[styles.holdingStatLabel, { color: colors.textTertiary }]}>TAC</Text>
                    <Text style={[styles.holdingStatVal, { color: colors.warning }]}>{h.tac != null ? `${h.tac.toFixed(2)}%` : "—"}</Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </SectionCard>

        <SectionCard icon="repeat" title="Historial de Transacciones">
          <View style={styles.customDateRow}>
            <View style={styles.customDateField}>
              <Text style={[styles.customDateLabel, { color: colors.textSecondary }]}>Desde</Text>
              <CalendarPicker
                value={txFrom}
                onChange={setTxFrom}
                placeholder="Seleccionar"
                maxDate={txTo || new Date().toISOString().split("T")[0]}
              />
            </View>
            <View style={styles.customDateField}>
              <Text style={[styles.customDateLabel, { color: colors.textSecondary }]}>Hasta</Text>
              <CalendarPicker
                value={txTo}
                onChange={setTxTo}
                placeholder="Seleccionar"
                minDate={txFrom}
                maxDate={new Date().toISOString().split("T")[0]}
              />
            </View>
            <TouchableOpacity
              style={[styles.customCalcBtn, { opacity: txFrom && txTo ? 1 : 0.5 }]}
              onPress={handleFetchTransactions}
              disabled={!txFrom || !txTo || txLoading}
            >
              {txLoading ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Ionicons name="search-outline" size={20} color="#FFF" />
              )}
            </TouchableOpacity>
          </View>

          {transactions.length > 0 && (
            <View style={{ marginTop: 12 }}>
              {transactions.map((tx: any) => (
                <View key={tx.id} style={[styles.txRow, { borderBottomColor: colors.separator }]}>
                  <View style={[styles.txTypeBadge, { backgroundColor: tx.type === "buy" ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)" }]}>
                    <Text style={[styles.txTypeText, { color: tx.type === "buy" ? colors.positive : colors.negative }]}>
                      {tx.type === "buy" ? "Compra" : "Venta"}
                    </Text>
                  </View>
                  <View style={styles.txInfo}>
                    <Text style={[styles.txName, { color: colors.text }]} numberOfLines={1}>{tx.nombre}</Text>
                    <Text style={[styles.txMeta, { color: colors.textSecondary }]}>
                      Serie {tx.serie} · {new Date(tx.date).toLocaleDateString("es-CL")}
                    </Text>
                  </View>
                  <View style={styles.txAmountWrap}>
                    <Text style={[styles.txAmount, { color: tx.type === "buy" ? colors.positive : colors.negative }]}>
                      {tx.type === "buy" ? "+" : "-"}{fmtCurrency(parseFloat(tx.amount))}
                    </Text>
                    <Text style={[styles.txCurrency, { color: colors.textTertiary }]}>{tx.moneda || "CLP"}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {transactions.length === 0 && !txLoading && (
            <Text style={[styles.emptySearch, { color: colors.textTertiary, marginTop: 12 }]}>
              Presiona buscar para ver transacciones
            </Text>
          )}
        </SectionCard>

        <DisclaimerBanner compact />

        <TouchableOpacity style={styles.exportBtn} onPress={handleExportPDF} activeOpacity={0.8}>
          <Ionicons name="download-outline" size={20} color="#FFF" />
          <Text style={styles.exportBtnText}>Generar Informe PDF</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={showAdminMenu} transparent animationType="fade" onRequestClose={() => setShowAdminMenu(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowAdminMenu(false)}>
          <View style={[styles.adminMenuContent, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Administrador de Cartera</Text>
              <TouchableOpacity onPress={() => setShowAdminMenu(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.adminMenuItem, { backgroundColor: isDark ? "rgba(16,185,129,0.08)" : "#F0FDF4", borderColor: isDark ? "rgba(16,185,129,0.2)" : "#D1FAE5" }]}
              onPress={handleOpenAddFromAdmin}
              activeOpacity={0.7}
            >
              <View style={[styles.adminMenuIcon, { backgroundColor: Colors.emerald + "20" }]}>
                <Ionicons name="add-circle" size={28} color={Colors.emerald} />
              </View>
              <View style={styles.adminMenuItemText}>
                <Text style={[styles.adminMenuItemTitle, { color: colors.text }]}>Realizar Aporte</Text>
                <Text style={[styles.adminMenuItemDesc, { color: colors.textSecondary }]}>Comprar cuotas de un fondo</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.adminMenuItem, { backgroundColor: isDark ? "rgba(239,68,68,0.06)" : "#FEF2F2", borderColor: isDark ? "rgba(239,68,68,0.2)" : "#FECACA" }]}
              onPress={handleOpenRedeemFromAdmin}
              activeOpacity={0.7}
            >
              <View style={[styles.adminMenuIcon, { backgroundColor: colors.negative + "20" }]}>
                <Ionicons name="trending-down" size={28} color={colors.negative} />
              </View>
              <View style={styles.adminMenuItemText}>
                <Text style={[styles.adminMenuItemTitle, { color: colors.text }]}>Realizar Rescate</Text>
                <Text style={[styles.adminMenuItemDesc, { color: colors.textSecondary }]}>Vender cuotas de un fondo en cartera</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
            </TouchableOpacity>

            <View style={[styles.adminMenuDivider, { borderColor: colors.separator }]} />

            <TouchableOpacity
              style={[styles.adminMenuItem, { backgroundColor: colors.chipBg, borderColor: colors.cardBorder }]}
              onPress={handleOpenEdit}
              activeOpacity={0.7}
            >
              <View style={[styles.adminMenuIcon, { backgroundColor: isDark ? "rgba(148,163,184,0.15)" : "rgba(100,116,139,0.08)" }]}>
                <Ionicons name="create-outline" size={28} color={colors.textSecondary} />
              </View>
              <View style={styles.adminMenuItemText}>
                <Text style={[styles.adminMenuItemTitle, { color: colors.text }]}>Editar Cartera</Text>
                <Text style={[styles.adminMenuItemDesc, { color: colors.textSecondary }]}>Nombre, moneda, fecha de inicio</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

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
                      style={[styles.serieChip, { backgroundColor: selectedSerie === s.serie ? Colors.emerald : colors.chipBg }]}
                      onPress={() => setSelectedSerie(s.serie)}
                    >
                      <Text style={[styles.serieChipText, { color: selectedSerie === s.serie ? "#FFF" : colors.chipText }]}>
                        {s.serie}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Fecha de Compra</Text>
                <View style={{ marginBottom: 12 }}>
                  <CalendarPicker
                    value={purchaseDate}
                    onChange={setPurchaseDate}
                    placeholder="Seleccionar fecha"
                    maxDate={new Date().toISOString().split("T")[0]}
                  />
                </View>

                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  Monto Invertido ({selectedSerie && selectedFund ? (selectedFund.series.find(s => s.serie === selectedSerie)?.moneda || "CLP") : "CLP"})
                </Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.searchBg, borderColor: colors.searchBorder, color: colors.text }]}
                  placeholder={selectedSerie && selectedFund && (selectedFund.series.find(s => s.serie === selectedSerie)?.moneda === "USD") ? "10000" : "1000000"}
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
                    style={[styles.modalBtn, { backgroundColor: Colors.emerald, opacity: selectedSerie && purchaseDate && amount ? 1 : 0.5 }]}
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

      <Modal visible={showEditPortfolio} transparent animationType="slide" onRequestClose={() => setShowEditPortfolio(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Editar Cartera</Text>
              <TouchableOpacity onPress={() => setShowEditPortfolio(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Nombre</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.searchBg, borderColor: colors.searchBorder, color: colors.text }]}
                value={editName}
                onChangeText={setEditName}
                placeholder="Nombre de la cartera"
                placeholderTextColor={colors.textTertiary}
              />

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Descripción</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.searchBg, borderColor: colors.searchBorder, color: colors.text, minHeight: 60 }]}
                value={editDesc}
                onChangeText={setEditDesc}
                placeholder="Descripción (opcional)"
                placeholderTextColor={colors.textTertiary}
                multiline
              />

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Fecha de Inicio</Text>
              <View style={{ marginBottom: 12 }}>
                <CalendarPicker
                  value={editDate}
                  onChange={setEditDate}
                  placeholder="Seleccionar fecha"
                  maxDate={new Date().toISOString().split("T")[0]}
                />
              </View>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Moneda</Text>
              <View style={styles.seriesChips}>
                <TouchableOpacity
                  style={[styles.serieChip, { backgroundColor: editCurrency === "CLP" ? Colors.emerald : colors.chipBg }]}
                  onPress={() => setEditCurrency("CLP")}
                >
                  <Text style={[styles.serieChipText, { color: editCurrency === "CLP" ? "#FFF" : colors.chipText }]}>CLP</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.serieChip, { backgroundColor: editCurrency === "USD" ? Colors.emerald : colors.chipBg }]}
                  onPress={() => setEditCurrency("USD")}
                >
                  <Text style={[styles.serieChipText, { color: editCurrency === "USD" ? "#FFF" : colors.chipText }]}>USD</Text>
                </TouchableOpacity>
              </View>

              <View style={[styles.addActions, { marginTop: 20 }]}>
                <TouchableOpacity
                  style={[styles.modalBtn, { backgroundColor: colors.searchBg }]}
                  onPress={() => setShowEditPortfolio(false)}
                >
                  <Text style={[styles.modalBtnText, { color: colors.textSecondary }]}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, { backgroundColor: Colors.emerald, opacity: editName.trim() ? 1 : 0.5 }]}
                  onPress={handleSaveEdit}
                  disabled={!editName.trim() || editPortfolioMutation.isPending}
                >
                  {editPortfolioMutation.isPending ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={[styles.modalBtnText, { color: "#FFF" }]}>Guardar</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={showRedeemModal} transparent animationType="slide" onRequestClose={() => setShowRedeemModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.cardBorder, maxHeight: "80%" }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Realizar Rescate</Text>
              <TouchableOpacity onPress={() => setShowRedeemModal(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView>
              {holdings.length === 0 ? (
                <View style={styles.emptyHoldings}>
                  <Ionicons name="folder-open-outline" size={36} color={colors.textTertiary} />
                  <Text style={[styles.emptyHText, { color: colors.textSecondary }]}>No hay fondos en la cartera para rescatar</Text>
                </View>
              ) : (
                <>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 0 }]}>Seleccionar Fondo</Text>
                  {holdings.map((h: any) => {
                    const hBal = h.marketValue != null ? h.marketValue : parseFloat(h.currentAmount || h.amountInvested) || 0;
                    const isSelected = redeemHoldingId === h.id;
                    return (
                      <TouchableOpacity
                        key={h.id}
                        style={[
                          styles.redeemFundItem,
                          {
                            borderColor: isSelected ? Colors.emerald : colors.separator,
                            backgroundColor: isSelected ? (isDark ? "rgba(16,185,129,0.08)" : "#F0FDF4") : "transparent",
                          },
                        ]}
                        onPress={() => handleSelectRedeemHolding(h)}
                        activeOpacity={0.7}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.fundItemName, { color: isSelected ? Colors.emerald : colors.text }]} numberOfLines={1}>{h.nombre}</Text>
                          <Text style={[styles.fundItemMeta, { color: colors.textSecondary }]}>
                            Serie {h.serie} · {h.moneda}
                          </Text>
                        </View>
                        <View style={{ alignItems: "flex-end" }}>
                          <Text style={[styles.redeemFundBal, { color: colors.text }]}>{fmtCurrency(hBal)}</Text>
                          <Text style={[styles.fundItemMeta, { color: colors.textTertiary }]}>{h.moneda}</Text>
                        </View>
                        {isSelected && <Ionicons name="checkmark-circle" size={20} color={Colors.emerald} style={{ marginLeft: 8 }} />}
                      </TouchableOpacity>
                    );
                  })}

                  {redeemHolding && (
                    <>
                      <View style={[styles.redeemAvailable, { backgroundColor: isDark ? "rgba(16,185,129,0.08)" : "#F0FDF4", borderColor: isDark ? "rgba(16,185,129,0.2)" : "#D1FAE5" }]}>
                        <Text style={[styles.redeemAvailLabel, { color: colors.textSecondary }]}>Saldo Disponible</Text>
                        <Text style={[styles.redeemAvailVal, { color: colors.text }]}>
                          {fmtCurrency(redeemAvailable)} {redeemHolding.moneda}
                        </Text>
                      </View>

                      <View style={styles.redeemQuickBtns}>
                        <TouchableOpacity
                          style={[styles.redeemQuickBtn, { backgroundColor: colors.negative + "18", borderColor: colors.negative + "40" }]}
                          onPress={() => { setRedeemAmount(String(redeemAvailable)); setRedeemError(""); setIsPartialRedeem(false); }}
                        >
                          <Text style={[styles.redeemQuickBtnText, { color: colors.negative }]}>Rescate Total</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.redeemQuickBtn, {
                            backgroundColor: isPartialRedeem ? (isDark ? "rgba(251,191,36,0.12)" : "#FFFBEB") : colors.chipBg,
                            borderColor: isPartialRedeem ? "#F59E0B" : colors.separator,
                          }]}
                          onPress={() => { setRedeemAmount(""); setRedeemError(""); setIsPartialRedeem(true); }}
                        >
                          <Text style={[styles.redeemQuickBtnText, { color: isPartialRedeem ? "#D97706" : colors.text }]}>Rescate Parcial</Text>
                        </TouchableOpacity>
                      </View>

                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Monto a Rescatar ({redeemHolding.moneda})</Text>
                      <TextInput
                        style={[styles.input, {
                          backgroundColor: isPartialRedeem ? (isDark ? "rgba(251,191,36,0.06)" : "#FFFBEB") : colors.searchBg,
                          borderColor: !redeemAmountValid ? colors.negative : (isPartialRedeem ? "#F59E0B" : colors.searchBorder),
                          color: colors.text,
                        }]}
                        value={redeemAmount}
                        onChangeText={(t) => { setRedeemAmount(t); setRedeemError(""); }}
                        keyboardType="numeric"
                        placeholder={redeemHolding.moneda === "USD" ? "1000" : "500000"}
                        placeholderTextColor={colors.textTertiary}
                      />
                      {(!redeemAmountValid || redeemError) && (
                        <Text style={[styles.redeemErrorText, { color: colors.negative }]}>
                          {redeemError || "Monto excede el patrimonio disponible en este fondo"}
                        </Text>
                      )}

                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Fecha de Rescate</Text>
                      <View style={{ marginBottom: 12 }}>
                        <CalendarPicker
                          value={redeemDate}
                          onChange={setRedeemDate}
                          placeholder="Seleccionar fecha"
                          minDate={redeemHolding.purchaseDate}
                          maxDate={new Date().toISOString().split("T")[0]}
                        />
                      </View>

                      <View style={styles.addActions}>
                        <TouchableOpacity
                          style={[styles.modalBtn, { backgroundColor: colors.searchBg }]}
                          onPress={() => setShowRedeemModal(false)}
                        >
                          <Text style={[styles.modalBtnText, { color: colors.textSecondary }]}>Cancelar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.modalBtn, { backgroundColor: colors.negative, opacity: redeemAmount && redeemDate && redeemAmountValid ? 1 : 0.5 }]}
                          onPress={handleRedeem}
                          disabled={!redeemAmount || !redeemDate || !redeemAmountValid || redeemMutation.isPending}
                        >
                          {redeemMutation.isPending ? (
                            <ActivityIndicator size="small" color="#FFF" />
                          ) : (
                            <Text style={[styles.modalBtnText, { color: "#FFF" }]}>Confirmar Rescate</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    </>
                  )}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {!!processingMsg && (
        <View style={styles.processingOverlay}>
          <View style={styles.processingBox}>
            <ActivityIndicator size="large" color={Colors.emerald} />
            <Text style={styles.processingText}>{processingMsg}</Text>
          </View>
        </View>
      )}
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
  metricCard: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 14, alignItems: "center" },
  metricLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  metricValue: { fontSize: 17, fontFamily: "Inter_700Bold", marginTop: 4 },
  section: { borderRadius: 16, borderWidth: 1, padding: 16, overflow: "hidden" },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", flex: 1 },
  returnsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  returnCell: { flex: 1, minWidth: "28%" as any, borderWidth: 1, borderRadius: 10, padding: 10, alignItems: "center" },
  returnLabel: { fontSize: 11, fontFamily: "Inter_500Medium" },
  returnValue: { fontSize: 14, fontFamily: "Inter_700Bold", marginTop: 4 },
  fxYtdRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 10, borderWidth: 1, padding: 12, marginTop: 12 },
  fxYtdLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  fxYtdLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  fxYtdValue: { fontSize: 14, fontFamily: "Inter_700Bold" },
  twrRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 10, borderWidth: 1, padding: 12, marginTop: 8 },
  twrNote: { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 10, textAlign: "center" as any },
  riskGrid: { flexDirection: "row", gap: 12 },
  riskItem: { flex: 1, alignItems: "center" },
  riskLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  riskValue: { fontSize: 14, fontFamily: "Inter_600SemiBold", marginTop: 4 },
  chartsRow: { flexDirection: "row", gap: 16, justifyContent: "space-around" },
  chartWrap: { alignItems: "center" },
  chartLabel: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: 8 },
  currToggle: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 },
  currToggleText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  hbarRow: { flexDirection: "row", alignItems: "center", marginBottom: 6, gap: 6 },
  hbarLabel: { width: 90, fontSize: 11, fontFamily: "Inter_400Regular" },
  hbarTrack: { flex: 1, height: 10, borderRadius: 5, overflow: "hidden" },
  hbarFill: { height: "100%" as any, borderRadius: 5 },
  hbarPct: { width: 40, textAlign: "right" as any, fontSize: 11, fontFamily: "Inter_600SemiBold" },
  topHoldingRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, gap: 10 },
  rankBadge: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  rankText: { fontSize: 11, fontFamily: "Inter_700Bold" },
  topHoldingName: { flex: 1, fontSize: 13, fontFamily: "Inter_500Medium" },
  topHoldingPct: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  tableHeaderRow: { flexDirection: "row", borderBottomWidth: 2, paddingBottom: 8 },
  tableHeaderCell: { fontSize: 10, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" as any },
  tableRow: { flexDirection: "row", borderBottomWidth: 1, paddingVertical: 8 },
  tableCell: { fontSize: 12, fontFamily: "Inter_500Medium" },
  tableFundCol: { width: 140, paddingRight: 8 },
  tableSerieCol: { width: 50, paddingRight: 4 },
  tableCol: { width: 65, textAlign: "right" as any, paddingRight: 6 },
  tableColSm: { width: 55, textAlign: "right" as any, paddingRight: 6 },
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
  infoRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1, gap: 8 },
  infoLabel: { fontSize: 13, fontFamily: "Inter_400Regular", flexShrink: 1 },
  infoValue: { fontSize: 13, fontFamily: "Inter_600SemiBold", flexShrink: 0 },
  exportBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: Colors.emerald, borderRadius: 14, paddingVertical: 16, marginTop: 4,
  },
  exportBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#FFFFFF" },
  adminMenuContent: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, borderWidth: 1, borderBottomWidth: 0, gap: 10 },
  adminMenuItem: { flexDirection: "row" as const, alignItems: "center" as const, padding: 16, borderRadius: 14, borderWidth: 1, gap: 14 },
  adminMenuIcon: { width: 48, height: 48, borderRadius: 14, alignItems: "center" as const, justifyContent: "center" as const },
  adminMenuItemText: { flex: 1 },
  adminMenuItemTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  adminMenuItemDesc: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  adminMenuDivider: { borderTopWidth: 1, marginVertical: 2 },
  redeemFundItem: { flexDirection: "row" as const, alignItems: "center" as const, padding: 14, borderRadius: 12, borderWidth: 1.5, marginBottom: 8 },
  redeemFundBal: { fontSize: 14, fontFamily: "Inter_700Bold" },
  redeemErrorText: { fontSize: 12, fontFamily: "Inter_500Medium", marginTop: 4 },
  processingOverlay: { position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center" as const, alignItems: "center" as const, zIndex: 999 },
  processingBox: { backgroundColor: "#1E293B", borderRadius: 16, padding: 28, alignItems: "center" as const, gap: 16, maxWidth: 300, marginHorizontal: 40 },
  processingText: { color: "#FFFFFF", fontSize: 14, fontFamily: "Inter_500Medium", textAlign: "center" as const },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" as const },
  modalContent: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, borderWidth: 1, borderBottomWidth: 0 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  searchInput: { borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, fontFamily: "Inter_400Regular", marginBottom: 12 },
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
  input: { borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, fontFamily: "Inter_400Regular" },
  addActions: { flexDirection: "row", gap: 12, marginTop: 20 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  modalBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  customDateRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  customDateField: { flex: 1 },
  customDateLabel: { fontSize: 11, fontFamily: "Inter_500Medium", marginBottom: 4 },
  customDateInput: { borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 13, fontFamily: "Inter_400Regular" },
  customCalcBtn: { backgroundColor: Colors.emerald, borderRadius: 10, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  customConsolidated: { borderRadius: 12, borderWidth: 1, padding: 14 },
  customConsRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 5 },
  customConsLabel: { fontSize: 13, fontFamily: "Inter_400Regular" },
  customConsValue: { fontSize: 14, fontFamily: "Inter_700Bold" },
  customHoldingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1 },
  customHoldingInfo: { flex: 1, marginRight: 12 },
  customHoldingName: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  customHoldingMeta: { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 2 },
  customHoldingReturns: { alignItems: "flex-end" },
  customHoldingPct: { fontSize: 14, fontFamily: "Inter_700Bold" },
  customHoldingCLP: { fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 2 },
  contribTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", marginBottom: 10 },
  contribChartArea: { borderTopWidth: 1, paddingTop: 8 },
  contribBarRow: { flexDirection: "row", alignItems: "center", paddingVertical: 6, gap: 8 },
  contribBarLabel: { width: 120 },
  contribBarName: { fontSize: 10, fontFamily: "Inter_500Medium" },
  contribBarChart: { flex: 1 },
  contribBarTrack: { height: 16, borderRadius: 4, overflow: "hidden" },
  contribBarSegment: { height: "100%" as any },
  contribBarValue: { width: 48, textAlign: "right" as any, fontSize: 12, fontFamily: "Inter_700Bold" },
  contribLegend: { flexDirection: "row", gap: 14, marginTop: 8, paddingTop: 6 },
  contribLegendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  contribLegendDot: { width: 8, height: 8, borderRadius: 2 },
  contribLegendText: { fontSize: 10, fontFamily: "Inter_400Regular" },
  contribSummaryRow: { borderTopWidth: 1, marginTop: 10, paddingTop: 8 },
  contribFooterRow: { flexDirection: "row" as const, justifyContent: "space-between" as const, marginTop: 6, gap: 8 },
  contribFooterItem: { alignItems: "center" as const, flex: 1 },
  contribFooterLabel: { fontSize: 10, fontFamily: "Inter_400Regular", marginBottom: 2 },
  contribFooterVal: { fontSize: 13, fontFamily: "Inter_700Bold" },
  redeemAvailable: { borderRadius: 12, borderWidth: 1, padding: 14, marginTop: 12 },
  redeemAvailLabel: { fontSize: 12, fontFamily: "Inter_400Regular" },
  redeemAvailVal: { fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 4 },
  redeemQuickBtns: { flexDirection: "row", gap: 10, marginTop: 14 },
  redeemQuickBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center", borderWidth: 1 },
  redeemQuickBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  txRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, gap: 10 },
  txTypeBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  txTypeText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  txInfo: { flex: 1 },
  txName: { fontSize: 13, fontFamily: "Inter_500Medium" },
  txMeta: { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 2 },
  txAmountWrap: { alignItems: "flex-end" },
  txAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },
  txCurrency: { fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 1 },
});
