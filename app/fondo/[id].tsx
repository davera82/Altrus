import React, { useState, useCallback } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Platform,
  useColorScheme,
  Linking,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { Ionicons, Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useQuery } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import { getRiskFromRent, getRiskColor, formatRent, getRentColor, formatTac, formatVolatilidad, formatSrri, getSrriColor, getSrriLabel, formatPatrimonio, getPerformanceLabel, getPerformanceColor, getSharpeLabel, getSharpeColor, formatAntiguedad, type CMFFondo, type FondoAgrupado, type ComposicionCartera } from "@/lib/fondos-data";
import { useFondos, useFondosInversion } from "@/lib/fondos-context";
import { getApiUrl, apiRequest } from "@/lib/query-client";
import PieChart from "@/components/PieChart";

const AGF_URLS: Record<string, string> = {
  "Ameris Capital": "https://www.ameriscapital.com/",
  "BICE Inversiones": "https://www.biceinversiones.cl/",
  "BTG Pactual Chile": "https://www.btgpactual.cl/",
  "Banchile": "https://www.banchileinversiones.cl/",
  "Banco Internacional": "https://www.bancointernacional.cl/",
  "Bancoestado": "https://www.bancoestado.cl/",
  "Bci": "https://www.bci.cl/",
  "Compass Group Chile": "https://www.cgcompass.com/",
  "Credicorp Capital": "https://www.credicorpcapital.com/",
  "Fintual": "https://fintual.cl/",
  "Itau": "https://www.itau.cl/",
  "Larrainvial": "https://www.larrainvial.com/",
  "MBI": "https://www.mbi.cl/",
  "Principal": "https://www.principal.cl/",
  "Prudential": "https://www.prudential.cl/",
  "Santander": "https://www.santander.cl/",
  "Scotia Chile": "https://www.scotiabankchile.cl/",
  "Security": "https://www.security.cl/",
  "Soyfocus": "https://www.soyfocus.com/",
  "Sura": "https://www.sura.cl/",
  "Toesca": "https://www.toesca.cl/",
  "Zurich Chile": "https://www.zurich.cl/",
};

function InfoRow({
  label,
  value,
  valueColor,
  isDark,
}: {
  label: string;
  value: string;
  valueColor?: string;
  isDark: boolean;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
  return (
    <View style={[styles.infoRow, { borderBottomColor: colors.separator }]}>
      <Text style={[styles.infoLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
        {label}
      </Text>
      <Text
        style={[
          styles.infoValue,
          { color: valueColor || colors.text, fontFamily: "Inter_600SemiBold" },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function SerieCard({
  serie,
  isDark,
  isSelected,
  onPress,
}: {
  serie: CMFFondo;
  isDark: boolean;
  isSelected: boolean;
  onPress: () => void;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.serieChip,
        {
          backgroundColor: isSelected ? Colors.emerald + "20" : colors.card,
          borderColor: isSelected ? Colors.emerald : colors.cardBorder,
        },
      ]}
    >
      <Text
        style={[
          styles.serieChipLabel,
          {
            color: isSelected ? Colors.emerald : colors.text,
            fontFamily: isSelected ? "Inter_700Bold" : "Inter_600SemiBold",
          },
        ]}
      >
        Serie {serie.serie}
      </Text>
      <Text style={[styles.serieChipSub, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
        {serie.claseInversionista}
      </Text>
    </Pressable>
  );
}

function SrriGauge({
  value,
  isDark,
}: {
  value: number | null;
  isDark: boolean;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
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
                    color: isCurrent ? segmentColors[idx] : colors.textTertiary,
                    fontFamily: isCurrent ? "Inter_700Bold" : "Inter_400Regular",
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
        <Text style={[gaugeStyles.endLabel, { color: colors.positive, fontFamily: "Inter_500Medium" }]}>
          Menor riesgo
        </Text>
        <Text style={[gaugeStyles.endLabel, { color: colors.negative, fontFamily: "Inter_500Medium" }]}>
          Mayor riesgo
        </Text>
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

function RentRow({
  label,
  series,
  isDark,
  field,
  isHighlight,
}: {
  label: string;
  series: CMFFondo[];
  isDark: boolean;
  field: "rentMtd" | "rent3m" | "rent6m" | "rentYtd" | "rentNominal1a" | "rentNominal3a" | "rentNominal5a" | "rentNominal10a" | "rentReal1a" | "rentReal3a" | "rentReal5a" | "rentReal10a";
  isHighlight?: boolean;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
  return (
    <View
      style={[
        styles.rentTableRow,
        {
          backgroundColor: isHighlight
            ? isDark ? "rgba(16, 185, 129, 0.06)" : "rgba(16, 185, 129, 0.04)"
            : "transparent",
          borderBottomColor: colors.separator,
        },
      ]}
    >
      <View style={styles.rentTableLabel}>
        <Text style={[styles.rentTableLabelText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
          {label}
        </Text>
      </View>
      {series.map((s) => (
        <View key={s.id} style={styles.rentTableCell}>
          <Text
            style={[
              styles.rentTableValue,
              {
                color: getRentColor(s[field], isDark),
                fontFamily: "Inter_600SemiBold",
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {formatRent(s[field])}
          </Text>
        </View>
      ))}
    </View>
  );
}

function ReglamentoButton({ foRun, isDark, colors, isFI }: { foRun: number; isDark: boolean; colors: any; isFI?: boolean }) {
  const [loading, setLoading] = useState(false);
  const tipoEntidad = isFI ? "FIRES" : "RGFMU";
  const pestania = isFI ? "20" : "56";
  const handlePress = useCallback(async () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLoading(true);
    try {
      if (isFI) {
        Linking.openURL(`https://www.cmfchile.cl/institucional/mercados/entidad.php?mercado=V&rut=${foRun}&tipoentidad=${tipoEntidad}&vig=VI&control=svs&pestania=${pestania}`);
      } else {
        const resp = await apiRequest("GET", `/api/reglamento/${foRun}`);
        const data = await resp.json();
        if (data.url) {
          Linking.openURL(data.url);
        } else {
          Linking.openURL(`https://www.cmfchile.cl/institucional/mercados/entidad.php?mercado=V&rut=${foRun}&tipoentidad=${tipoEntidad}&vig=VI&control=svs&pestania=${pestania}`);
        }
      }
    } catch {
      Linking.openURL(`https://www.cmfchile.cl/institucional/mercados/entidad.php?mercado=V&rut=${foRun}&tipoentidad=${tipoEntidad}&vig=VI&control=svs&pestania=${pestania}`);
    } finally {
      setLoading(false);
    }
  }, [foRun, isFI, tipoEntidad, pestania]);

  return (
    <Pressable
      onPress={handlePress}
      disabled={loading}
      style={({ pressed }) => [
        styles.folletoButton,
        {
          backgroundColor: isDark ? Colors.navyLight : "#F1F5F9",
          borderColor: isDark ? "rgba(96, 165, 250, 0.3)" : "rgba(59, 130, 246, 0.2)",
          opacity: pressed || loading ? 0.65 : 1,
        },
      ]}
    >
      <Ionicons name="book" size={20} color={isDark ? "#60A5FA" : "#3B82F6"} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.folletoTitle, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
          Reglamento Interno
        </Text>
        <Text style={[styles.folletoSub, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
          {loading ? "Obteniendo PDF vigente..." : "Ver PDF del reglamento en CMF"}
        </Text>
      </View>
      {loading ? (
        <ActivityIndicator size="small" color={isDark ? "#60A5FA" : "#3B82F6"} />
      ) : (
        <Feather name="external-link" size={16} color={isDark ? "#60A5FA" : "#3B82F6"} />
      )}
    </Pressable>
  );
}

export default function FondoDetailScreen() {
  const { id, tipo } = useLocalSearchParams<{ id: string; tipo?: string }>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const webTopPadding = Platform.OS === "web" ? 67 : 0;

  const isFI = tipo === "FI";
  const fmContext = useFondos();
  const fiContext = useFondosInversion();
  const { addToCompare, compareList } = fmContext;
  const contextFondos = isFI ? fiContext.fondosAgrupados : fmContext.fondosAgrupados;
  const fondo = contextFondos.find((f) => String(f.foRun) === id);
  const [selectedSerieIdx, setSelectedSerieIdx] = useState(0);
  const [folletoLoading, setFolletoLoading] = useState(false);

  const openFolleto = useCallback(async (foRun: number, serie: string) => {
    setFolletoLoading(true);
    try {
      if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const baseUrl = getApiUrl();
      const url = new URL(`/api/folleto/${foRun}/${encodeURIComponent(serie)}`, baseUrl);
      const res = await fetch(url.toString());
      if (!res.ok) throw new Error("No encontrado");
      const data = await res.json();
      if (data?.url) {
        await Linking.openURL(data.url);
      } else {
        throw new Error("URL no disponible");
      }
    } catch (err) {
      const fallbackUrl = `https://www.cmfchile.cl/institucional/mercados/entidad.php?mercado=V&rut=${foRun}&tipoentidad=${isFI ? "FIRES" : "RGFMU"}&vig=VI&control=svs&pestania=${isFI ? 20 : 68}`;
      Alert.alert(
        "Folleto no disponible",
        "No se encontro el folleto para esta serie. Se abrira la pagina CMF del fondo.",
        [
          { text: "Cancelar", style: "cancel" },
          { text: "Abrir CMF", onPress: () => Linking.openURL(fallbackUrl) },
        ]
      );
    } finally {
      setFolletoLoading(false);
    }
  }, []);

  const { data: carteraData, isLoading: carteraLoading } = useQuery({
    queryKey: ["/api/cartera", id],
    queryFn: async () => {
      const baseUrl = getApiUrl();
      const url = new URL(`/api/cartera/${id}`, baseUrl);
      const res = await fetch(url.toString());
      if (!res.ok) return null;
      const data = await res.json();
      return data;
    },
    enabled: !!id,
    staleTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
  });

  if (!fondo) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.errorState}>
          <Feather name="alert-circle" size={48} color={colors.textTertiary} />
          <Text style={[styles.errorText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
            Fondo no encontrado
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={[styles.backButton, { backgroundColor: Colors.emerald }]}
          >
            <Text style={[styles.backButtonText, { fontFamily: "Inter_600SemiBold" }]}>Volver</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const selectedSerie = fondo.series[selectedSerieIdx] || fondo.series[0];
  const riesgo = getRiskFromRent(fondo);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={isDark ? [Colors.navy, Colors.deepBlue] : [Colors.deepBlue, "#0D1F3C"]}
        style={[styles.header, { paddingTop: insets.top + webTopPadding + 8 }]}
      >
        <View style={styles.headerNav}>
          <Pressable
            onPress={() => {
              if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
            style={styles.navButton}
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </Pressable>
          <Text
            style={[styles.headerNavTitle, { fontFamily: "Inter_600SemiBold" }]}
            numberOfLines={1}
          >
            {fondo.nombre}
          </Text>
          <View style={styles.navButton} />
        </View>

        <View style={styles.headerBody}>
          <View style={styles.headerTopRow}>
            <View style={styles.agfTag}>
              <Text style={[styles.agfTagText, { fontFamily: "Inter_500Medium" }]}>{fondo.agf}</Text>
            </View>
            {isFI && (
              <View style={[styles.seriesCountTag, { backgroundColor: "rgba(251, 146, 60, 0.2)" }]}>
                <Ionicons name="business" size={12} color="#FB923C" />
                <Text style={[styles.seriesCountText, { color: "#FB923C", fontFamily: "Inter_600SemiBold" }]}>
                  Fondo de Inversion
                </Text>
              </View>
            )}
            <View style={styles.seriesCountTag}>
              <Feather name="layers" size={12} color="#94A3B8" />
              <Text style={[styles.seriesCountText, { fontFamily: "Inter_500Medium" }]}>
                {fondo.seriesCount} {fondo.seriesCount === 1 ? "serie" : "series"}
              </Text>
            </View>
          </View>
          <Text style={[styles.fondoNameLarge, { fontFamily: "Inter_700Bold" }]}>
            {fondo.nombre}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[styles.fondoCategoria, { fontFamily: "Inter_400Regular" }]}>
              {fondo.categoriaDetalle}
            </Text>
            <View style={{ backgroundColor: fondo.moneda === "USD" ? "rgba(96, 165, 250, 0.2)" : "rgba(148, 163, 184, 0.15)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
              <Text style={{ fontSize: 11, color: fondo.moneda === "USD" ? "#60A5FA" : "#94A3B8", fontFamily: "Inter_600SemiBold" }}>
                {fondo.moneda}
              </Text>
            </View>
          </View>
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Feather name="layers" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Series Disponibles
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.seriesRow}>
            {fondo.series.map((s, idx) => (
              <SerieCard
                key={s.id}
                serie={s}
                isDark={isDark}
                isSelected={idx === selectedSerieIdx}
                onPress={() => {
                  if (Platform.OS !== "web") Haptics.selectionAsync();
                  setSelectedSerieIdx(idx);
                }}
              />
            ))}
          </ScrollView>
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Feather name="file-text" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Características - Serie {selectedSerie.serie}
            </Text>
          </View>
          <InfoRow label="AGF" value={selectedSerie.agf} isDark={isDark} />
          <InfoRow label="Serie" value={selectedSerie.serie} isDark={isDark} />
          <InfoRow label="Clase Inversionista" value={selectedSerie.claseInversionista} isDark={isDark} />
          <InfoRow label="Categoría" value={selectedSerie.categoriaDetalle} isDark={isDark} />
          <InfoRow label="Tipo" value={selectedSerie.categoria} isDark={isDark} />
          <InfoRow label="Tipo Inversión" value={fondo.tipoInversion} isDark={isDark} />
          <InfoRow label="Moneda" value={fondo.moneda} isDark={isDark} />
          <InfoRow label="Patrimonio" value={formatPatrimonio(selectedSerie.patrimonio, fondo.moneda)} isDark={isDark} />
          {fondo.tipoFondo && (
            <InfoRow label="Tipo Legal" value={fondo.tipoFondo} isDark={isDark} />
          )}
          <InfoRow label="Antigüedad" value={formatAntiguedad(fondo.antiguedadAnos)} isDark={isDark} />
          <InfoRow
            label="Monto Mínimo"
            value={selectedSerie.minAmount !== null && selectedSerie.minAmount !== undefined ? (selectedSerie.minAmountMoneda === "USD" ? `USD ${selectedSerie.minAmount.toLocaleString("en-US")}` : `$${selectedSerie.minAmount.toLocaleString("es-CL")}`) : "Sin mínimo"}
            isDark={isDark}
          />
          <InfoRow label="RUN" value={String(selectedSerie.foRun)} isDark={isDark} />
          <InfoRow label="Fecha Cierre Datos" value={
            selectedSerie.fechaReporte
              ? (() => {
                  const fr = selectedSerie.fechaReporte;
                  const y = parseInt(fr.slice(0, 4));
                  const m = parseInt(fr.slice(4, 6)) - 1;
                  const d = parseInt(fr.slice(6, 8));
                  const cierre = new Date(y, m, d);
                  cierre.setDate(cierre.getDate() - 1);
                  return `${String(cierre.getDate()).padStart(2, "0")}/${String(cierre.getMonth() + 1).padStart(2, "0")}/${cierre.getFullYear()}`;
                })()
              : "N/D"
          } isDark={isDark} />
        </View>

        {!isFI && <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="shield-checkmark" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Perfil de Riesgo - Serie {selectedSerie.serie}
            </Text>
          </View>
          {selectedSerie.fechaStats ? (
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8, paddingHorizontal: 4 }}>
              <Ionicons name="time-outline" size={12} color={isDark ? "#94A3B8" : "#64748B"} />
              <Text style={{ color: isDark ? "#94A3B8" : "#64748B", fontSize: 11, marginLeft: 4, fontFamily: "Inter_400Regular" }}>
                Indicadores al {selectedSerie.fechaStats.length === 8
                  ? `${selectedSerie.fechaStats.slice(6, 8)}/${selectedSerie.fechaStats.slice(4, 6)}/${selectedSerie.fechaStats.slice(0, 4)}`
                  : selectedSerie.fechaStats}
              </Text>
            </View>
          ) : null}
          <View style={styles.riskHeaderRow}>
            <View style={[styles.riskLevelBadge, { backgroundColor: getSrriColor(selectedSerie.srri, isDark) + "20" }]}>
              <Text style={[styles.riskLevelText, { color: getSrriColor(selectedSerie.srri, isDark), fontFamily: "Inter_700Bold" }]}>
                {selectedSerie.srri !== null ? `SRRI ${selectedSerie.srri}/7` : "Sin datos SRRI"}
              </Text>
            </View>
            <Text style={[styles.riskLevelLabel, { color: getSrriColor(selectedSerie.srri, isDark), fontFamily: "Inter_600SemiBold" }]}>
              Riesgo {getSrriLabel(selectedSerie.srri)}
            </Text>
          </View>
          <SrriGauge value={selectedSerie.srri} isDark={isDark} />
          <View style={[styles.riskMetricsRow, { borderTopColor: colors.separator }]}>
            <View style={styles.riskMetric}>
              <Text style={[styles.riskMetricLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                Volatilidad
              </Text>
              <Text style={[styles.riskMetricValue, { color: getSrriColor(selectedSerie.srri, isDark), fontFamily: "Inter_700Bold" }]}>
                {formatVolatilidad(selectedSerie.volatilidad)}
              </Text>
            </View>
            <View style={[styles.riskMetricDivider, { backgroundColor: colors.separator }]} />
            <View style={styles.riskMetric}>
              <Text style={[styles.riskMetricLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                RAR
              </Text>
              <Text style={[styles.riskMetricValue, { color: selectedSerie.indRarPond !== null ? getRentColor(selectedSerie.indRarPond, isDark) : colors.textTertiary, fontFamily: "Inter_700Bold" }]}>
                {selectedSerie.indRarPond !== null ? selectedSerie.indRarPond.toFixed(2) : "N/D"}
              </Text>
            </View>
            <View style={[styles.riskMetricDivider, { backgroundColor: colors.separator }]} />
            <View style={styles.riskMetric}>
              <Text style={[styles.riskMetricLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                TAC
              </Text>
              <Text style={[styles.riskMetricValue, { color: isDark ? "#FBBF24" : "#D97706", fontFamily: "Inter_700Bold" }]}>
                {formatTac(selectedSerie.tac)}
              </Text>
            </View>
          </View>
        </View>}

        {!isFI && <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="wallet" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Patrimonio Administrado
            </Text>
          </View>
          <View style={styles.patrimonioRow}>
            <Text style={[styles.patrimonioValue, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              {formatPatrimonio(fondo.patrimonio, fondo.moneda)}
            </Text>
            <Text style={[styles.patrimonioLabel, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
              Patrimonio neto del fondo
            </Text>
          </View>
          {fondo.bestPerformanceRating !== null && (
            <View style={[styles.performanceRow, { borderTopColor: colors.separator }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={[styles.perfStars, { backgroundColor: getPerformanceColor(selectedSerie.performanceRating, isDark) + "20" }]}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Ionicons
                      key={star}
                      name={star <= (selectedSerie.performanceRating || 0) ? "star" : "star-outline"}
                      size={14}
                      color={getPerformanceColor(selectedSerie.performanceRating, isDark)}
                    />
                  ))}
                </View>
                <Text style={[styles.perfLabel, { color: getPerformanceColor(selectedSerie.performanceRating, isDark), fontFamily: "Inter_600SemiBold" }]}>
                  {getPerformanceLabel(selectedSerie.performanceRating)}
                </Text>
              </View>
              <Text style={[styles.perfSub, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                Rating AAFM - Serie {selectedSerie.serie}
              </Text>
            </View>
          )}
        </View>}

        {!isFI && <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Feather name="target" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Benchmark de Referencia
            </Text>
          </View>
          <View style={styles.benchmarkBox}>
            <Ionicons name="analytics" size={20} color={Colors.emerald} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.benchmarkName, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
                {fondo.benchmark}
              </Text>
              <Text style={[styles.benchmarkSub, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                Indice de referencia estimado segun categoria
              </Text>
            </View>
          </View>
          <View style={[styles.benchmarkMeta, { borderTopColor: colors.separator }]}>
            <View style={styles.benchmarkMetaItem}>
              <Text style={[styles.benchmarkMetaLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>Categoria</Text>
              <Text style={[styles.benchmarkMetaValue, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>{fondo.categoriaDetalle}</Text>
            </View>
            <View style={styles.benchmarkMetaItem}>
              <Text style={[styles.benchmarkMetaLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>Moneda</Text>
              <Text style={[styles.benchmarkMetaValue, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>{fondo.moneda}</Text>
            </View>
          </View>
        </View>}

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="pie-chart" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              {carteraData ? "Composicion de Cartera" : "Composicion Estimada"}
            </Text>
          </View>
          {carteraLoading ? (
            <View style={styles.carteraLoading}>
              <ActivityIndicator size="small" color={Colors.emerald} />
              <Text style={[styles.compDisclaimer, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                Consultando CMF...
              </Text>
            </View>
          ) : carteraData ? (
            <>
              <View style={styles.compBar}>
                {carteraData.pctRentaVariable > 0 && (
                  <View style={[styles.compSegment, { flex: carteraData.pctRentaVariable, backgroundColor: isDark ? "#60A5FA" : "#3B82F6" }]} />
                )}
                {carteraData.pctRentaFija > 0 && (
                  <View style={[styles.compSegment, { flex: carteraData.pctRentaFija, backgroundColor: isDark ? "#34D399" : "#059669" }]} />
                )}
                {carteraData.pctOtros > 0 && (
                  <View style={[styles.compSegment, { flex: carteraData.pctOtros, backgroundColor: isDark ? "#94A3B8" : "#64748B" }]} />
                )}
              </View>
              <View style={styles.compLegend}>
                {carteraData.pctRentaVariable > 0 && (
                  <View style={styles.compLegendItem}>
                    <View style={[styles.compDot, { backgroundColor: isDark ? "#60A5FA" : "#3B82F6" }]} />
                    <Text style={[styles.compLegendText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                      Renta Variable {carteraData.pctRentaVariable}%
                    </Text>
                  </View>
                )}
                {carteraData.pctRentaFija > 0 && (
                  <View style={styles.compLegendItem}>
                    <View style={[styles.compDot, { backgroundColor: isDark ? "#34D399" : "#059669" }]} />
                    <Text style={[styles.compLegendText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                      Renta Fija {carteraData.pctRentaFija}%
                    </Text>
                  </View>
                )}
                {carteraData.pctOtros > 0 && (
                  <View style={styles.compLegendItem}>
                    <View style={[styles.compDot, { backgroundColor: isDark ? "#94A3B8" : "#64748B" }]} />
                    <Text style={[styles.compLegendText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                      Otros {carteraData.pctOtros}%
                    </Text>
                  </View>
                )}
              </View>
              {carteraData.tipoInstrumentoBreakdown && carteraData.tipoInstrumentoBreakdown.length > 0 && (
                <View style={[styles.carteraDetail, { borderTopColor: colors.separator }]}>
                  <PieChart data={carteraData.tipoInstrumentoBreakdown} title="Tipo de Instrumento" isDark={isDark} />
                </View>
              )}
              {carteraData.monedaBreakdown && carteraData.monedaBreakdown.length > 0 && (
                <View style={[styles.carteraDetail, { borderTopColor: colors.separator }]}>
                  <PieChart data={carteraData.monedaBreakdown} title="Moneda" isDark={isDark} colors={["#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6"]} />
                </View>
              )}
              {carteraData.paisBreakdown && carteraData.paisBreakdown.length > 0 && (
                <View style={[styles.carteraDetail, { borderTopColor: colors.separator }]}>
                  <PieChart data={carteraData.paisBreakdown} title="País Emisor" isDark={isDark} colors={["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6", "#F97316", "#6366F1", "#84CC16", "#06B6D4", "#A855F7"]} />
                </View>
              )}
              {carteraData.riesgoBreakdown && carteraData.riesgoBreakdown.length > 0 && (
                <View style={[styles.carteraDetail, { borderTopColor: colors.separator }]}>
                  <PieChart data={carteraData.riesgoBreakdown} title="Clasificacion de Riesgo" isDark={isDark} colors={["#10B981", "#22D3EE", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#94A3B8"]} />
                </View>
              )}
              {carteraData.plazoPromedioDias != null && (
                <View style={[styles.carteraDetail, { borderTopColor: colors.separator }]}>
                  <View style={styles.plazoPromedioRow}>
                    <Ionicons name="calendar-outline" size={16} color={Colors.emerald} />
                    <Text style={[styles.holdingsTitle, { color: colors.text, fontFamily: "Inter_600SemiBold", marginBottom: 0 }]}>
                      Plazo Promedio Ponderado
                    </Text>
                  </View>
                  <Text style={[styles.plazoValue, { color: Colors.emerald, fontFamily: "Inter_700Bold" }]}>
                    {carteraData.plazoPromedioDias} dias
                    {carteraData.plazoPromedioDias >= 365 && (
                      <Text style={[styles.plazoYears, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                        {" "}({(carteraData.plazoPromedioDias / 365).toFixed(1)} anos)
                      </Text>
                    )}
                  </Text>
                  <Text style={[styles.plazoDisclaimer, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                    Vencimiento promedio de los instrumentos de deuda en la cartera de inversiones, ponderado por su participacion porcentual
                  </Text>
                </View>
              )}
              {carteraData.topHoldings && carteraData.topHoldings.length > 0 && (
                <View style={[styles.carteraDetail, { borderTopColor: colors.separator }]}>
                  <Text style={[styles.holdingsTitle, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
                    Mayores Posiciones
                  </Text>
                  {carteraData.topHoldings.map((h: any, i: number) => (
                    <View key={i} style={[styles.holdingRow, i < carteraData.topHoldings.length - 1 && { borderBottomColor: colors.separator, borderBottomWidth: StyleSheet.hairlineWidth }]}>
                      <View style={styles.holdingRank}>
                        <Text style={[styles.holdingRankText, { color: colors.textTertiary, fontFamily: "Inter_600SemiBold" }]}>
                          {i + 1}
                        </Text>
                      </View>
                      <View style={styles.holdingInfo}>
                        <Text style={[styles.holdingName, { color: colors.text, fontFamily: "Inter_600SemiBold" }]} numberOfLines={1}>
                          {h.nombre}
                        </Text>
                        <Text style={[styles.holdingMeta, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]} numberOfLines={1}>
                          {h.tipo} · {h.moneda}{h.riesgo && h.riesgo !== "NA" ? ` · ${h.riesgo}` : ""}
                        </Text>
                      </View>
                      <View style={styles.holdingPctContainer}>
                        <Text style={[styles.holdingPct, { color: Colors.emerald, fontFamily: "Inter_700Bold" }]}>
                          {h.pct}%
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
              <Text style={[styles.compDisclaimer, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                Fuente: CMF Chile - Periodo {carteraData.periodo}
              </Text>
            </>
          ) : (
            <>
              <View style={styles.compBar}>
                {fondo.composicion.renta_variable > 0 && (
                  <View style={[styles.compSegment, { flex: fondo.composicion.renta_variable, backgroundColor: isDark ? "#60A5FA" : "#3B82F6" }]} />
                )}
                {fondo.composicion.renta_fija > 0 && (
                  <View style={[styles.compSegment, { flex: fondo.composicion.renta_fija, backgroundColor: isDark ? "#34D399" : "#059669" }]} />
                )}
                {fondo.composicion.money_market > 0 && (
                  <View style={[styles.compSegment, { flex: fondo.composicion.money_market, backgroundColor: isDark ? "#FBBF24" : "#D97706" }]} />
                )}
                {fondo.composicion.otros > 0 && (
                  <View style={[styles.compSegment, { flex: fondo.composicion.otros, backgroundColor: isDark ? "#94A3B8" : "#64748B" }]} />
                )}
              </View>
              <View style={styles.compLegend}>
                {fondo.composicion.renta_variable > 0 && (
                  <View style={styles.compLegendItem}>
                    <View style={[styles.compDot, { backgroundColor: isDark ? "#60A5FA" : "#3B82F6" }]} />
                    <Text style={[styles.compLegendText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                      Renta Variable {fondo.composicion.renta_variable}%
                    </Text>
                  </View>
                )}
                {fondo.composicion.renta_fija > 0 && (
                  <View style={styles.compLegendItem}>
                    <View style={[styles.compDot, { backgroundColor: isDark ? "#34D399" : "#059669" }]} />
                    <Text style={[styles.compLegendText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                      Renta Fija {fondo.composicion.renta_fija}%
                    </Text>
                  </View>
                )}
                {fondo.composicion.money_market > 0 && (
                  <View style={styles.compLegendItem}>
                    <View style={[styles.compDot, { backgroundColor: isDark ? "#FBBF24" : "#D97706" }]} />
                    <Text style={[styles.compLegendText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                      Money Market {fondo.composicion.money_market}%
                    </Text>
                  </View>
                )}
                {fondo.composicion.otros > 0 && (
                  <View style={styles.compLegendItem}>
                    <View style={[styles.compDot, { backgroundColor: isDark ? "#94A3B8" : "#64748B" }]} />
                    <Text style={[styles.compLegendText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                      Otros {fondo.composicion.otros}%
                    </Text>
                  </View>
                )}
              </View>
              <Text style={[styles.compDisclaimer, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                Estimacion basada en la categoria del fondo
              </Text>
            </>
          )}
        </View>

        {!isFI && <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="pulse" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Indicadores de Consistencia
            </Text>
          </View>
          <View style={styles.consistRow}>
            <View style={styles.consistMetric}>
              <Text style={[styles.consistLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                Sharpe Ratio
              </Text>
              <Text style={[styles.consistValue, { color: getSharpeColor(fondo.consistencia.sharpe, isDark), fontFamily: "Inter_700Bold" }]}>
                {fondo.consistencia.sharpe !== null ? fondo.consistencia.sharpe.toFixed(2) : "N/D"}
              </Text>
              <Text style={[styles.consistSub, { color: getSharpeColor(fondo.consistencia.sharpe, isDark), fontFamily: "Inter_500Medium" }]}>
                {getSharpeLabel(fondo.consistencia.sharpe)}
              </Text>
            </View>
            <View style={[styles.consistDivider, { backgroundColor: colors.separator }]} />
            <View style={styles.consistMetric}>
              <Text style={[styles.consistLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                Periodos Positivos
              </Text>
              <Text style={[styles.consistValue, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
                {fondo.consistencia.returnsPositive}/{fondo.consistencia.totalPeriods}
              </Text>
              <Text style={[styles.consistSub, { color: fondo.consistencia.totalPeriods > 0 && fondo.consistencia.returnsPositive / fondo.consistencia.totalPeriods >= 0.7 ? (isDark ? "#34D399" : "#059669") : colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
                {fondo.consistencia.totalPeriods > 0 ? `${Math.round(fondo.consistencia.returnsPositive / fondo.consistencia.totalPeriods * 100)}%` : "N/D"}
              </Text>
            </View>
            <View style={[styles.consistDivider, { backgroundColor: colors.separator }]} />
            <View style={styles.consistMetric}>
              <Text style={[styles.consistLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                RAR
              </Text>
              <Text style={[styles.consistValue, { color: selectedSerie.indRarPond !== null ? getRentColor(selectedSerie.indRarPond, isDark) : colors.textTertiary, fontFamily: "Inter_700Bold" }]}>
                {selectedSerie.indRarPond !== null ? selectedSerie.indRarPond.toFixed(2) : "N/D"}
              </Text>
              <Text style={[styles.consistSub, { color: colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
                Rent. Aj. Riesgo
              </Text>
            </View>
          </View>
        </View>}

        {!isFI && <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="stats-chart" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Rentabilidad por Serie
            </Text>
          </View>

          {fondo.series.length > 3 && (
            <View style={styles.scrollHint}>
              <Feather name="chevrons-right" size={14} color={Colors.emerald} />
              <Text style={[styles.scrollHintText, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                Desliza para ver mas series
              </Text>
            </View>
          )}

          <View style={styles.rentTableWrapper}>
            <View style={[styles.rentTableFixed, { borderRightColor: colors.separator }]}>
              <View style={[styles.rentTableFixedCell, { borderBottomColor: colors.separator }]}>
                <Text style={[styles.rentTableHeaderText, { color: colors.textTertiary, fontFamily: "Inter_600SemiBold" }]}>
                  Periodo
                </Text>
              </View>
              <View style={[styles.rentTableFixedCell, { backgroundColor: isDark ? "rgba(251, 191, 36, 0.06)" : "rgba(251, 191, 36, 0.04)", borderBottomColor: colors.separator }]}>
                <Text style={[styles.rentTableLabelText, { color: isDark ? "#FBBF24" : "#D97706", fontFamily: "Inter_600SemiBold" }]}>
                  TAC
                </Text>
              </View>
              {[
                { label: "MTD", highlight: false },
                { label: "3 Meses", highlight: false },
                { label: "6 Meses", highlight: false },
                { label: "YTD", highlight: true },
                { label: "1 Ano", highlight: true },
                { label: "3 Anos", highlight: false },
                { label: "5 Anos", highlight: false },
              ].map((row) => (
                <View
                  key={row.label}
                  style={[
                    styles.rentTableFixedCell,
                    {
                      backgroundColor: row.highlight
                        ? isDark ? "rgba(16, 185, 129, 0.06)" : "rgba(16, 185, 129, 0.04)"
                        : "transparent",
                      borderBottomColor: colors.separator,
                    },
                  ]}
                >
                  <Text style={[styles.rentTableLabelText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                    {row.label}
                  </Text>
                </View>
              ))}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rentTableScroll}>
              <View>
                <View style={[styles.rentScrollRow, { borderBottomColor: colors.separator }]}>
                  {fondo.series.map((s) => (
                    <View key={s.id} style={styles.rentScrollCell}>
                      <Text style={[styles.rentScrollHeader, { color: Colors.emerald, fontFamily: "Inter_600SemiBold" }]}>
                        {s.serie}
                      </Text>
                      <Text style={[styles.rentScrollClase, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                        {s.claseInversionista.length > 10 ? s.claseInversionista.slice(0, 10) + ".." : s.claseInversionista}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={[styles.rentScrollRow, { backgroundColor: isDark ? "rgba(251, 191, 36, 0.06)" : "rgba(251, 191, 36, 0.04)", borderBottomColor: colors.separator }]}>
                  {fondo.series.map((s) => (
                    <View key={s.id} style={styles.rentScrollCell}>
                      <Text style={[styles.rentScrollValue, { color: isDark ? "#FBBF24" : "#D97706", fontFamily: "Inter_600SemiBold" }]}>
                        {formatTac(s.tac)}
                      </Text>
                    </View>
                  ))}
                </View>

                {([
                  { field: "rentMtd" as const, highlight: false },
                  { field: "rent3m" as const, highlight: false },
                  { field: "rent6m" as const, highlight: false },
                  { field: "rentYtd" as const, highlight: true },
                  { field: "rentNominal1a" as const, highlight: true },
                  { field: "rentNominal3a" as const, highlight: false },
                  { field: "rentNominal5a" as const, highlight: false },
                ]).map((row) => (
                  <View
                    key={row.field}
                    style={[
                      styles.rentScrollRow,
                      {
                        backgroundColor: row.highlight
                          ? isDark ? "rgba(16, 185, 129, 0.06)" : "rgba(16, 185, 129, 0.04)"
                          : "transparent",
                        borderBottomColor: colors.separator,
                      },
                    ]}
                  >
                    {fondo.series.map((s) => (
                      <View key={s.id} style={styles.rentScrollCell}>
                        <Text
                          style={[
                            styles.rentScrollValue,
                            {
                              color: getRentColor(s[row.field], isDark),
                              fontFamily: "Inter_600SemiBold",
                            },
                          ]}
                        >
                          {formatRent(s[row.field])}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>}

        {!isFI && <Pressable
          onPress={() => openFolleto(fondo.foRun, selectedSerie.serie)}
          disabled={folletoLoading}
          style={({ pressed }) => [
            styles.folletoButton,
            {
              backgroundColor: isDark ? Colors.navyLight : "#F1F5F9",
              borderColor: isDark ? "rgba(96, 165, 250, 0.3)" : "rgba(59, 130, 246, 0.2)",
              opacity: pressed || folletoLoading ? 0.65 : 1,
            },
          ]}
        >
          {folletoLoading ? (
            <ActivityIndicator size="small" color={isDark ? "#60A5FA" : "#3B82F6"} />
          ) : (
            <Ionicons name="document-text" size={20} color={isDark ? "#60A5FA" : "#3B82F6"} />
          )}
          <View style={{ flex: 1 }}>
            <Text style={[styles.folletoTitle, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
              Folleto Informativo - Serie {selectedSerie.serie}
            </Text>
            <Text style={[styles.folletoSub, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
              {folletoLoading ? "Obteniendo documento..." : "Abrir PDF oficial de la CMF"}
            </Text>
          </View>
          <Feather name="external-link" size={16} color={isDark ? "#60A5FA" : "#3B82F6"} />
        </Pressable>}

        <ReglamentoButton foRun={fondo.foRun} isDark={isDark} colors={colors} isFI={isFI} />

        {!isFI && <Pressable
          onPress={() => {
            if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            addToCompare(fondo);
            router.push("/(tabs)/comparador");
          }}
          disabled={compareList.length >= 3 && !compareList.some((c) => c.foRun === fondo.foRun)}
          style={({ pressed }) => [
            styles.folletoButton,
            {
              backgroundColor: compareList.some((c) => c.foRun === fondo.foRun)
                ? isDark ? "rgba(16, 185, 129, 0.15)" : "rgba(16, 185, 129, 0.1)"
                : isDark ? Colors.navyLight : "#F1F5F9",
              borderColor: compareList.some((c) => c.foRun === fondo.foRun)
                ? Colors.emerald
                : isDark ? "rgba(96, 165, 250, 0.3)" : "rgba(59, 130, 246, 0.2)",
              opacity: pressed ? 0.85 : (compareList.length >= 3 && !compareList.some((c) => c.foRun === fondo.foRun)) ? 0.5 : 1,
            },
          ]}
        >
          <Ionicons
            name="git-compare"
            size={20}
            color={compareList.some((c) => c.foRun === fondo.foRun) ? Colors.emerald : isDark ? "#60A5FA" : "#3B82F6"}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.folletoTitle, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
              {compareList.some((c) => c.foRun === fondo.foRun) ? "Ver en Comparador" : "Comparar con otros fondos"}
            </Text>
            <Text style={[styles.folletoSub, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
              {compareList.some((c) => c.foRun === fondo.foRun)
                ? `${compareList.length}/3 fondos seleccionados`
                : compareList.length >= 3
                  ? "Maximo 3 fondos"
                  : `${compareList.length}/3 fondos seleccionados`}
            </Text>
          </View>
          <Feather
            name="chevron-right"
            size={16}
            color={compareList.some((c) => c.foRun === fondo.foRun) ? Colors.emerald : isDark ? "#60A5FA" : "#3B82F6"}
          />
        </Pressable>}

        {AGF_URLS[fondo.agf] && (
          <Pressable
            onPress={() => {
              if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              Linking.openURL(AGF_URLS[fondo.agf]);
            }}
            style={({ pressed }) => [
              styles.invertirButton,
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <LinearGradient
              colors={[Colors.emerald, "#059669"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.invertirGradient}
            >
              <Ionicons name="trending-up" size={20} color="#FFFFFF" />
              <Text style={[styles.invertirText, { fontFamily: "Inter_700Bold" }]}>
                Invertir en {fondo.agf}
              </Text>
              <Feather name="external-link" size={16} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
        )}

        <View style={[styles.cmfBadge, { backgroundColor: isDark ? Colors.navyLight : "#F1F5F9" }]}>
          <Ionicons name="shield-checkmark" size={16} color={Colors.emerald} />
          <Text style={[styles.cmfText, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
            {isFI ? "Datos CMF Chile - FIRES" : "Datos AAFM Chile"}
          </Text>
        </View>

        <DisclaimerBanner />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingBottom: 24 },
  headerNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  navButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerNavTitle: { fontSize: 16, color: "#FFFFFF", flex: 1, textAlign: "center" as const },
  headerBody: { paddingHorizontal: 20 },
  headerTopRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  agfTag: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(16, 185, 129, 0.2)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  agfTagText: { fontSize: 12, color: "#34D399" },
  seriesCountTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(148, 163, 184, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  seriesCountText: { fontSize: 12, color: "#94A3B8" },
  fondoNameLarge: { fontSize: 22, color: "#FFFFFF", letterSpacing: -0.5, marginBottom: 4 },
  fondoCategoria: { fontSize: 13, color: "#94A3B8" },
  scrollContent: { paddingTop: 16 },
  section: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 16, flex: 1 },
  seriesRow: { gap: 10 },
  serieChip: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: "center",
    minWidth: 100,
  },
  serieChipLabel: { fontSize: 14, marginBottom: 2 },
  serieChipSub: { fontSize: 11 },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  infoLabel: { fontSize: 13, flex: 1 },
  infoValue: { fontSize: 13, textAlign: "right" as const, flex: 1 },
  rentTableWrapper: { flexDirection: "row" },
  rentTableFixed: { width: 70, borderRightWidth: 1 },
  rentTableFixedCell: { height: 44, justifyContent: "center", borderBottomWidth: 1, paddingHorizontal: 4 },
  rentTableScroll: { flex: 1 },
  rentScrollRow: { flexDirection: "row", height: 44, borderBottomWidth: 1, alignItems: "center" },
  rentScrollCell: { width: 80, alignItems: "center", justifyContent: "center" },
  rentScrollHeader: { fontSize: 14, textAlign: "center" as const },
  rentScrollClase: { fontSize: 10, textAlign: "center" as const, marginTop: 2 },
  rentScrollValue: { fontSize: 14, textAlign: "center" as const },
  scrollHint: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 10 },
  scrollHintText: { fontSize: 11 },
  rentTableLabelText: { fontSize: 13 },
  rentTableHeaderText: { fontSize: 13, textAlign: "center" as const },
  errorState: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  errorText: { fontSize: 16 },
  backButton: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  backButtonText: { fontSize: 15, color: "#FFFFFF" },
  riskHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  riskLevelBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  riskLevelText: { fontSize: 14 },
  riskLevelLabel: { fontSize: 14 },
  riskMetricsRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    paddingTop: 14,
    marginTop: 4,
  },
  riskMetric: {
    flex: 1,
    alignItems: "center",
  },
  riskMetricLabel: { fontSize: 11, marginBottom: 4 },
  riskMetricValue: { fontSize: 16 },
  riskMetricDivider: { width: 1, height: 32 },
  folletoButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  folletoTitle: { fontSize: 15 },
  folletoSub: { fontSize: 11, marginTop: 2 },
  invertirButton: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    borderRadius: 14,
    overflow: "hidden" as const,
  },
  invertirGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    borderRadius: 14,
  },
  invertirText: {
    fontSize: 16,
    color: "#FFFFFF",
  },
  cmfBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 12,
    borderRadius: 10,
  },
  cmfText: { fontSize: 13 },
  patrimonioRow: { alignItems: "center", paddingVertical: 8 },
  patrimonioValue: { fontSize: 28, letterSpacing: -0.5 },
  patrimonioLabel: { fontSize: 12, marginTop: 4 },
  performanceRow: { borderTopWidth: 1, paddingTop: 14, marginTop: 14 },
  perfStars: { flexDirection: "row", gap: 2, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  perfLabel: { fontSize: 14 },
  perfSub: { fontSize: 11, marginTop: 6 },
  benchmarkBox: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  benchmarkName: { fontSize: 16 },
  benchmarkSub: { fontSize: 11, marginTop: 2 },
  benchmarkMeta: { flexDirection: "row", borderTopWidth: 1, paddingTop: 14, marginTop: 12 },
  benchmarkMetaItem: { flex: 1 },
  benchmarkMetaLabel: { fontSize: 11, marginBottom: 4 },
  benchmarkMetaValue: { fontSize: 13 },
  compBar: { flexDirection: "row", height: 16, borderRadius: 8, overflow: "hidden" as const, gap: 2 },
  compSegment: { borderRadius: 4 },
  compLegend: { flexDirection: "row", flexWrap: "wrap" as const, gap: 12, marginTop: 14 },
  compLegendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  compDot: { width: 10, height: 10, borderRadius: 5 },
  compLegendText: { fontSize: 12 },
  compDisclaimer: { fontSize: 10, marginTop: 12, fontStyle: "italic" as const },
  carteraLoading: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 16, justifyContent: "center" },
  carteraDetail: { borderTopWidth: 1, marginTop: 14, paddingTop: 10 },
  carteraDetailRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6 },
  carteraDetailLabel: { fontSize: 12, flex: 1 },
  carteraDetailValue: { fontSize: 12, textAlign: "right" as const },
  consistRow: { flexDirection: "row", alignItems: "flex-start" },
  consistMetric: { flex: 1, alignItems: "center" },
  consistLabel: { fontSize: 11, marginBottom: 6, textAlign: "center" as const },
  consistValue: { fontSize: 20 },
  consistSub: { fontSize: 11, marginTop: 4 },
  consistDivider: { width: 1, height: 48, marginTop: 8 },
  holdingsTitle: { fontSize: 13, marginBottom: 8 },
  holdingRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, gap: 10 },
  holdingRank: { width: 20, alignItems: "center" },
  holdingRankText: { fontSize: 12 },
  holdingInfo: { flex: 1 },
  holdingName: { fontSize: 13 },
  holdingMeta: { fontSize: 11, marginTop: 2 },
  holdingPctContainer: { minWidth: 48, alignItems: "flex-end" },
  holdingPct: { fontSize: 14 },
  plazoPromedioRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  plazoValue: { fontSize: 22, marginBottom: 2 },
  plazoYears: { fontSize: 14 },
  plazoDisclaimer: { fontSize: 11, marginTop: 2 },
});
