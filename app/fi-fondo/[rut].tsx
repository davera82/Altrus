import React from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Platform,
  useColorScheme,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { Ionicons, Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useQuery } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { useAuth } from "@/contexts/AuthContext";
import { UpgradePrompt } from "@/components/UpgradePrompt";

const ASSET_COLORS: Record<string, string> = {
  CFM: "#3B82F6",
  OIIF: "#1B3A4B",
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
};

const ASSET_LABELS: Record<string, string> = {
  CFM: "Cuotas Fondos Mutuos",
  OIIF: "Otros Inst. de Inversión Financiera",
  CFI: "Cuotas Fondos de Inversión",
  BE: "Bonos de Empresas",
  ACC: "Acciones",
  DPF: "Depósitos a Plazo Fijo",
  BEC: "Bonos Empresas Convertibles",
  LH: "Letras Hipotecarias",
  BONOS: "Bonos",
  IFNR: "Inst. de Fomento No Reajustable",
  CFIE: "Cuotas FI Extranjeros",
  BPF: "Bonos de Prenda Facturas",
  PE: "Pagarés de Empresas",
  ACCEXT: "Acciones Extranjeras",
  BEXT: "Bonos Extranjeros",
};

interface FIPeriodDates {
  fechaInicio: string;
  fechaFin: string;
}

interface FISerieReturn {
  serie: string;
  moneda: string;
  lastDate: string;
  valorCuota: number | null;
  rentMtd: number | null;
  rentMtdPrecio: number | null;
  rent3m: number | null;
  rent3mPrecio: number | null;
  rent6m: number | null;
  rent6mPrecio: number | null;
  rentYtd: number | null;
  rentYtdPrecio: number | null;
  rent1a: number | null;
  rent1aPrecio: number | null;
  rent3a: number | null;
  rent3aPrecio: number | null;
  rent5a: number | null;
  rent5aPrecio: number | null;
  periodDates?: Record<string, FIPeriodDates>;
}

interface FIReturnsData {
  rut: string;
  series: FISerieReturn[];
  updatedAt: number | null;
  lastComputed: string | null;
}

interface FIDividend {
  fecha: string;
  factor: number;
  drop_pct: number;
  series_affected: string[];
}

interface FIDividendsData {
  rut: string;
  name: string;
  dividends: FIDividend[];
}

const PERIOD_LABELS: { key: keyof FISerieReturn; label: string }[] = [
  { key: "rentMtdPrecio", label: "MTD" },
  { key: "rent3mPrecio", label: "3M" },
  { key: "rent6mPrecio", label: "6M" },
  { key: "rentYtdPrecio", label: "YTD" },
  { key: "rent1aPrecio", label: "1A" },
  { key: "rent3aPrecio", label: "3A" },
  { key: "rent5aPrecio", label: "5A" },
];

function fmtRent(v: number | null): string {
  if (v === null || v === undefined) return "—";
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function rentColor(v: number | null, isDark: boolean): string {
  if (v === null || v === undefined) return isDark ? "#64748B" : "#94A3B8";
  if (v > 0) return isDark ? "#2D6A8A" : "#0F2530";
  if (v < 0) return isDark ? "#F87171" : "#DC2626";
  return isDark ? "#94A3B8" : "#64748B";
}

function formatReturnDate(dateStr: string): string {
  if (!dateStr) return "—";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

const MONTH_NAMES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function formatPeriodo(periodo: string): string {
  if (!periodo || periodo.length < 6) return periodo || "—";
  const year = periodo.substring(0, 4);
  const monthIdx = parseInt(periodo.substring(4, 6), 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return periodo;
  return `${MONTH_NAMES[monthIdx]} ${year}`;
}

interface FIPortfolioData {
  metadata: {
    timestamp: string;
    source: string;
    periodo: string;
  };
  fund: {
    rut: string;
    name: string;
    administradora: string;
    tipo: string;
    currency: string;
    categoria_acafi?: string;
  };
  market_data: {
    last_value_cuota: number;
    date: string;
    serie: string;
  };
  portfolio_summary: {
    top_issuers: { name: string; percentage: number; instrument: string }[];
    asset_class_dist: Record<string, number>;
    risk_classification: Record<string, number>;
    total_instruments: number;
  };
}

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
    <View style={[st.infoRow, { borderBottomColor: colors.separator }]}>
      <Text style={[st.infoLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
        {label}
      </Text>
      <Text
        style={[st.infoValue, { color: valueColor || colors.text, fontFamily: "Inter_600SemiBold" }]}
      >
        {value}
      </Text>
    </View>
  );
}

function SectionCard({
  title,
  icon,
  children,
  isDark,
}: {
  title: string;
  icon: string;
  children: React.ReactNode;
  isDark: boolean;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
  return (
    <View style={[st.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
      <View style={st.sectionHeader}>
        <Ionicons name={icon as any} size={18} color={Colors.petrol} />
        <Text style={[st.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

export default function FIFundDetailScreen() {
  const { rut } = useLocalSearchParams<{ rut: string }>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const webTopPadding = Platform.OS === "web" ? 67 : 0;
  const { user } = useAuth();
  const tier = user?.subscriptionTier ?? "basico";

  const rutNum = rut?.split("-")[0] || rut || "";

  const { data, isLoading, isError } = useQuery<FIPortfolioData>({
    queryKey: ["/api/fi-portfolio", rutNum],
    staleTime: 1000 * 60 * 30,
    enabled: !!rutNum,
  });

  const { data: returnsData, isLoading: returnsLoading } = useQuery<FIReturnsData>({
    queryKey: ["/api/fi-returns", rut || ""],
    staleTime: 1000 * 60 * 15,
    enabled: !!rut,
  });

  const { data: dividendsData } = useQuery<FIDividendsData>({
    queryKey: ["/api/fi-dividendos", rut || ""],
    staleTime: 1000 * 60 * 30,
    enabled: !!rut,
  });

  const handleBack = () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  };

  if (tier === "basico") {
    return (
      <View style={[st.container, { backgroundColor: colors.background }]}>
        <LinearGradient
          colors={isDark ? [Colors.navy, Colors.deepBlue] : [Colors.deepBlue, "#0D1F3C"]}
          style={[st.header, { paddingTop: insets.top + webTopPadding + 12 }]}
        >
          <Pressable onPress={handleBack} style={st.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={[st.headerTitle, { fontFamily: "Inter_600SemiBold" }]}>Fondo de Inversión</Text>
          <View style={{ width: 40 }} />
        </LinearGradient>
        <UpgradePrompt
          feature="Fondos de Inversión"
          description="Suscríbase a Pro para acceder a los detalles de fondos de inversión"
        />
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={[st.container, { backgroundColor: colors.background }]}>
        <LinearGradient
          colors={isDark ? [Colors.navy, Colors.deepBlue] : [Colors.deepBlue, "#0D1F3C"]}
          style={[st.header, { paddingTop: insets.top + webTopPadding + 12 }]}
        >
          <Pressable onPress={handleBack} style={st.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={[st.headerTitle, { fontFamily: "Inter_600SemiBold" }]}>Fondo de Inversión</Text>
          <View style={{ width: 40 }} />
        </LinearGradient>
        <View style={st.centered}>
          <ActivityIndicator size="large" color={Colors.petrol} />
          <Text style={[st.centeredText, { color: colors.textSecondary }]}>Cargando información...</Text>
        </View>
      </View>
    );
  }

  if (isError || !data || !data.fund) {
    return (
      <View style={[st.container, { backgroundColor: colors.background }]}>
        <LinearGradient
          colors={isDark ? [Colors.navy, Colors.deepBlue] : [Colors.deepBlue, "#0D1F3C"]}
          style={[st.header, { paddingTop: insets.top + webTopPadding + 12 }]}
        >
          <Pressable onPress={handleBack} style={st.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={[st.headerTitle, { fontFamily: "Inter_600SemiBold" }]}>Fondo de Inversión</Text>
          <View style={{ width: 40 }} />
        </LinearGradient>
        <View style={st.centered}>
          <Feather name="alert-circle" size={48} color={colors.negative} />
          <Text style={[st.centeredText, { color: colors.textSecondary }]}>
            No se encontró información para este fondo
          </Text>
          <Pressable onPress={handleBack} style={[st.retryBtn, { backgroundColor: Colors.petrol }]} accessibilityRole="button" accessibilityLabel="Volver">
            <Text style={[st.retryText, { fontFamily: "Inter_600SemiBold" }]}>Volver</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const fund = data.fund;
  const market = data.market_data;
  const summary = data.portfolio_summary;
  const meta = data.metadata;

  const assetEntries = Object.entries(summary.asset_class_dist || {}).sort(([, a], [, b]) => b - a);
  const totalPct = assetEntries.reduce((sum, [, v]) => sum + v, 0) || 1;
  const riskEntries = Object.entries(summary.risk_classification || {}).sort(([, a], [, b]) => b - a);

  return (
    <View style={[st.container, { backgroundColor: colors.background }]}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <LinearGradient
          colors={isDark ? [Colors.navy, Colors.deepBlue] : [Colors.deepBlue, "#0D1F3C"]}
          style={[st.header, { paddingTop: insets.top + webTopPadding + 12 }]}
        >
          <Pressable onPress={handleBack} style={st.backBtn} testID="fi-detail-back" accessibilityRole="button" accessibilityLabel="Volver">
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={[st.headerTitle, { fontFamily: "Inter_600SemiBold" }]} numberOfLines={1}>
            Fondo de Inversión
          </Text>
          <View style={{ width: 40 }} />
        </LinearGradient>

        <View style={[st.heroCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <Text style={[st.heroName, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
            {fund.name}
          </Text>
          <Text style={[st.heroAdmin, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
            {fund.administradora}
          </Text>

          <View style={st.heroBadges}>
            <View style={[st.badge, { backgroundColor: "rgba(27,58,75,0.1)" }]}>
              <Text style={[st.badgeText, { color: Colors.petrol, fontFamily: "Inter_600SemiBold" }]}>
                {fund.tipo}
              </Text>
            </View>
            {fund.currency ? (
              <View style={[st.badge, { backgroundColor: fund.currency === "USD" ? "rgba(59,130,246,0.1)" : "rgba(148,163,184,0.08)" }]}>
                <Text style={[st.badgeText, { color: fund.currency === "USD" ? "#3B82F6" : colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
                  {fund.currency}
                </Text>
              </View>
            ) : null}
            <View style={[st.badge, { backgroundColor: "rgba(148,163,184,0.08)" }]}>
              <Text style={[st.badgeText, { color: colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
                RUT {fund.rut}
              </Text>
            </View>
          </View>

        </View>

        <SectionCard title="Información General" icon="information-circle" isDark={isDark}>
          <InfoRow label="Administradora" value={fund.administradora} isDark={isDark} />
          <InfoRow label="Tipo de Fondo" value={fund.tipo} isDark={isDark} />
          {fund.categoria_acafi ? <InfoRow label="Categoría ACAFI" value={fund.categoria_acafi} isDark={isDark} /> : null}
          <InfoRow label="Moneda" value={fund.currency || "Sin información"} isDark={isDark} />
          <InfoRow label="RUT" value={fund.rut} isDark={isDark} />
          <InfoRow
            label="Series"
            value={
              returnsData && returnsData.series && returnsData.series.length > 0
                ? returnsData.series.map((s) => s.serie).join(", ")
                : market.serie || "—"
            }
            isDark={isDark}
          />
          <InfoRow label="Total Instrumentos" value={String(summary.total_instruments)} isDark={isDark} />
          <InfoRow label="Fecha Valor Cuota" value={
            (returnsData?.series && returnsData.series.length > 0 && returnsData.series[0].lastDate)
              ? returnsData.series[0].lastDate
              : market.date || "—"
          } isDark={isDark} />
          <InfoRow label="Cartera Disponible" value={formatPeriodo(meta.periodo)} isDark={isDark} />
        </SectionCard>

        <SectionCard title="Rentabilidades" icon="trending-up" isDark={isDark}>
          {returnsLoading ? (
            <View style={{ alignItems: "center" as const, paddingVertical: 16 }}>
              <ActivityIndicator size="small" color={Colors.petrol} />
              <Text style={[st.returnsMeta, { color: colors.textTertiary, marginTop: 8 }]}>
                Calculando rentabilidades...
              </Text>
            </View>
          ) : returnsData && returnsData.series && returnsData.series.length > 0 ? (
            <View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  <View style={st.retHeaderRow}>
                    <View style={st.retSerieCell} />
                    {PERIOD_LABELS.map(p => (
                      <View key={p.label} style={st.retPeriodCell}>
                        <Text style={[st.retPeriodLabel, { color: colors.textTertiary }]}>{p.label}</Text>
                      </View>
                    ))}
                  </View>
                  {returnsData.series.map((sr) => (
                    <View key={sr.serie} style={[st.retDataRow, { borderTopColor: colors.separator }]}>
                      <View style={st.retSerieCell}>
                        <Text style={[st.retSerieText, { color: Colors.petrol }]} numberOfLines={1}>
                          {sr.serie}
                        </Text>
                        {sr.moneda ? (
                          <Text style={[st.retMonedaText, { color: colors.textTertiary }]}>{sr.moneda}</Text>
                        ) : null}
                      </View>
                      {PERIOD_LABELS.map(p => (
                        <View key={p.label} style={st.retPeriodCell}>
                          <Text style={[st.retValue, { color: rentColor(sr[p.key] as number | null, isDark) }]}>
                            {fmtRent(sr[p.key] as number | null)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
              <View style={[st.retDateInfo, { borderTopColor: colors.separator }]}>
                {returnsData.series.map((sr) => (
                  <View key={sr.serie} style={st.retDateRow}>
                    <Ionicons name="calendar-outline" size={12} color={colors.textTertiary} />
                    <Text style={[st.returnsMeta, { color: colors.textTertiary }]}>
                      {returnsData.series.length > 1 ? `${sr.serie}: ` : ""}Valor cuota al {sr.lastDate || "—"}
                      {sr.valorCuota ? ` — $${sr.valorCuota.toLocaleString("es-CL", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}` : ""}
                    </Text>
                  </View>
                ))}
                {(() => {
                  const firstSerie = returnsData.series[0];
                  const pd = firstSerie?.periodDates;
                  if (!pd || Object.keys(pd).length === 0) return null;
                  const periodOrder = ["MTD", "YTD", "3M", "6M", "1A", "3A", "5A"];
                  const entries = periodOrder
                    .filter((k) => pd[k])
                    .map((k) => `${k}: ${pd[k].fechaInicio} → ${pd[k].fechaFin}`);
                  if (entries.length === 0) return null;
                  return (
                    <View style={st.retDateRow}>
                      <Ionicons name="time-outline" size={12} color={colors.textTertiary} />
                      <Text style={[st.returnsMeta, { color: colors.textTertiary }]}>
                        {entries.join("  |  ")}
                      </Text>
                    </View>
                  );
                })()}
                <View style={st.retDateRow}>
                  <Ionicons name="shield-checkmark-outline" size={12} color={Colors.petrol} />
                  <Text style={[st.returnsMeta, { color: Colors.petrol }]}>
                    Retornos del Valor Cuota. No consideran dividendos
                  </Text>
                </View>
                {returnsData.lastComputed ? (
                  <View style={st.retDateRow}>
                    <Ionicons name="time-outline" size={12} color={colors.textTertiary} />
                    <Text style={[st.returnsMeta, { color: colors.textTertiary }]}>
                      Calculado: {returnsData.lastComputed}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : (
            <View style={{ alignItems: "center" as const, paddingVertical: 16 }}>
              <Feather name="bar-chart-2" size={24} color={colors.textTertiary} />
              <Text style={[st.returnsMeta, { color: colors.textTertiary, marginTop: 8, textAlign: "center" as const }]}>
                Rentabilidades no disponibles para este fondo
              </Text>
            </View>
          )}
        </SectionCard>

        {dividendsData && dividendsData.dividends && dividendsData.dividends.length > 0 && (
          <SectionCard title="Dividendos Estimados por Modelo" icon="cash" isDark={isDark}>
            {dividendsData.dividends.map((div, idx) => (
              <View key={String(idx)} style={[st.dividendRow, { borderBottomColor: colors.separator }]}>
                <View style={st.dividendHeader}>
                  <View style={st.dividendDateBox}>
                    <Ionicons name="calendar" size={14} color={Colors.petrol} />
                    <Text style={[st.dividendDate, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
                      {div.fecha}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <View style={[st.dividendDropBadge, { backgroundColor: "rgba(27,58,75,0.1)" }]}>
                      <Text style={[st.dividendDropText, { color: Colors.petrol, fontFamily: "Inter_600SemiBold" }]}>
                        {(Math.abs(parseFloat(String(div.drop_pct).replace("%", "")))).toFixed(2)}%
                      </Text>
                    </View>
                    <Text style={[{ fontSize: 10, marginTop: 2, color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                      Porcentaje de distribución
                    </Text>
                  </View>
                </View>
                <View style={st.dividendDetails}>
                  <Text style={[st.dividendLabel, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
                    Factor: {Number(div.factor).toFixed(8)}
                  </Text>
                  <Text style={[st.dividendLabel, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
                    Series: {div.series_affected.join(", ")}
                  </Text>
                </View>
              </View>
            ))}
            <View style={[st.disclaimerBox, { backgroundColor: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)", borderColor: colors.separator }]}>
              <Ionicons name="information-circle-outline" size={14} color={colors.textTertiary} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={[st.disclaimerTitle, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
                  Metodología de Estimación de Dividendos
                </Text>
                <Text style={[st.disclaimerText, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                  La información referente a la distribución de dividendos, fechas de pago y factores de ajuste ha sido generada mediante un modelo cuantitativo de estimación propio. Estos datos no provienen de reportes oficiales emitidos por las Administradoras de Fondos ni por entidades reguladoras, y deben utilizarse estrictamente con fines referenciales o de análisis preliminar.
                </Text>
                <Text style={[st.disclaimerText, { color: colors.textTertiary, fontFamily: "Inter_400Regular", marginTop: 6 }]}>
                  Se identifican los días de pago buscando caídas abruptas en el valor cuota que rompen estadísticamente con la inercia del mercado, utilizando un análisis de Z-Score combinado con filtros de magnitud absoluta. Para aislar el porcentaje exacto, el modelo neutraliza el efecto del mercado interpolando la rentabilidad en los días hábiles adyacentes.
                </Text>
                <Text style={[st.disclaimerText, { color: colors.textTertiary, fontFamily: "Inter_400Regular", marginTop: 6 }]}>
                  Los resultados están sujetos a margen de error por redondeo de decimales publicados, posibles falsos positivos en escenarios de estrés extremo del mercado, y sesgo de interpolación. Para fines contables, tributarios o de auditoría, remítase a los certificados oficiales de la respectiva administradora del fondo.
                </Text>
              </View>
            </View>
          </SectionCard>
        )}

        {assetEntries.length > 0 && (
          <SectionCard title="Composición por Tipo de Activo" icon="pie-chart" isDark={isDark}>
            <View style={st.assetBar}>
              {assetEntries.map(([k, v]) => {
                const w = Math.max(Math.round((v / totalPct) * 100), 1);
                return <View key={k} style={{ width: w + "%", height: 10, backgroundColor: ASSET_COLORS[k] || "#64748B" }} />;
              })}
            </View>
            <View style={st.assetList}>
              {assetEntries.map(([k, v]) => (
                <View key={k} style={[st.assetRow, { borderBottomColor: colors.separator }]}>
                  <View style={st.assetInfo}>
                    <View style={[st.assetDot, { backgroundColor: ASSET_COLORS[k] || "#64748B" }]} />
                    <View>
                      <Text style={[st.assetCode, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
                        {k}
                      </Text>
                      <Text style={[st.assetLabel, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                        {ASSET_LABELS[k] || k}
                      </Text>
                    </View>
                  </View>
                  <Text style={[st.assetPct, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
                    {v.toFixed(2)}%
                  </Text>
                </View>
              ))}
            </View>
          </SectionCard>
        )}

        {riskEntries.length > 0 && (
          <SectionCard title="Clasificación de Riesgo" icon="shield-checkmark" isDark={isDark}>
            {riskEntries.map(([k, v]) => (
              <View key={k} style={[st.riskRow, { borderBottomColor: colors.separator }]}>
                <Text style={[st.riskLabel, { color: colors.text, fontFamily: "Inter_500Medium" }]}>{k}</Text>
                <View style={st.riskBarWrap}>
                  <View style={[st.riskBarBg, { backgroundColor: isDark ? "#1E3050" : "#E2E8F0" }]}>
                    <View style={[st.riskBarFill, { width: Math.min(v, 100) + "%", backgroundColor: Colors.petrol }]} />
                  </View>
                  <Text style={[st.riskPct, { color: colors.textSecondary, fontFamily: "Inter_600SemiBold" }]}>
                    {v.toFixed(1)}%
                  </Text>
                </View>
              </View>
            ))}
          </SectionCard>
        )}

        {summary.top_issuers && summary.top_issuers.length > 0 && (
          <SectionCard title="Principales Emisores" icon="list" isDark={isDark}>
            {summary.top_issuers.slice(0, 15).map((iss, idx) => (
              <View key={String(idx)} style={[st.issuerRow, { borderBottomColor: colors.separator }]}>
                <View style={[st.issuerRankBox, { backgroundColor: idx < 3 ? "rgba(27,58,75,0.1)" : "rgba(148,163,184,0.06)" }]}>
                  <Text style={[st.issuerRank, { color: idx < 3 ? Colors.petrol : colors.textTertiary, fontFamily: "Inter_700Bold" }]}>
                    {String(idx + 1)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[st.issuerName, { color: colors.text, fontFamily: "Inter_500Medium" }]} numberOfLines={1}>
                    {iss.name}
                  </Text>
                  <Text style={[st.issuerInst, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                    {ASSET_LABELS[iss.instrument] || iss.instrument}
                  </Text>
                </View>
                <Text style={[st.issuerPct, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
                  {iss.percentage.toFixed(2)}%
                </Text>
              </View>
            ))}
            {summary.top_issuers.length > 15 && (
              <Text style={[st.moreText, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                +{summary.top_issuers.length - 15} emisores adicionales
              </Text>
            )}
          </SectionCard>
        )}

        <View style={{ height: insets.bottom + (Platform.OS === "web" ? 34 : 0) + 40 }} />
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  headerTitle: { fontSize: 17, color: "#FFFFFF" },
  heroCard: {
    marginHorizontal: 16,
    marginTop: -1,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    gap: 12,
  },
  heroName: { fontSize: 18, lineHeight: 24 },
  heroAdmin: { fontSize: 13, lineHeight: 18 },
  heroBadges: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  badgeText: { fontSize: 12 },
  section: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    gap: 2,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 16 },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  infoLabel: { fontSize: 13, flex: 1 },
  infoValue: { fontSize: 13, textAlign: "right", flex: 1 },
  assetBar: { flexDirection: "row", height: 10, borderRadius: 5, overflow: "hidden", marginBottom: 12 },
  assetList: { gap: 0 },
  assetRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  assetInfo: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  assetDot: { width: 10, height: 10, borderRadius: 3 },
  assetCode: { fontSize: 13 },
  assetLabel: { fontSize: 11, marginTop: 1 },
  assetPct: { fontSize: 14 },
  riskRow: { paddingVertical: 10, borderBottomWidth: 1, gap: 6 },
  riskLabel: { fontSize: 13 },
  riskBarWrap: { flexDirection: "row", alignItems: "center", gap: 10 },
  riskBarBg: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden" },
  riskBarFill: { height: 8, borderRadius: 4 },
  riskPct: { fontSize: 13, width: 50, textAlign: "right" },
  issuerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  issuerRankBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  issuerRank: { fontSize: 12 },
  issuerName: { fontSize: 13 },
  issuerInst: { fontSize: 11, marginTop: 1 },
  issuerPct: { fontSize: 14 },
  moreText: { fontSize: 12, textAlign: "center", paddingTop: 10 },
  retHeaderRow: { flexDirection: "row", alignItems: "center", marginBottom: 4, paddingBottom: 6 },
  retDataRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderTopWidth: 1 },
  retSerieCell: { width: 64, paddingRight: 4 },
  retSerieText: { fontSize: 13, fontFamily: "Inter_700Bold" },
  retMonedaText: { fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 1 },
  retPeriodCell: { width: 62, alignItems: "center" as const },
  retPeriodLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" as const },
  retValue: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  retDateInfo: { borderTopWidth: 1, paddingTop: 10, marginTop: 8, gap: 4 },
  retDateRow: { flexDirection: "row", alignItems: "center" as const, gap: 4 },
  returnsMeta: { fontSize: 11, fontFamily: "Inter_400Regular" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 20 },
  centeredText: { fontSize: 16, fontFamily: "Inter_500Medium", textAlign: "center" },
  retryBtn: { paddingHorizontal: 24, paddingVertical: 10, borderRadius: 12, marginTop: 8 },
  retryText: { fontSize: 14, color: "#FFFFFF" },
  dividendRow: { paddingVertical: 12, borderBottomWidth: 1, gap: 8 },
  dividendHeader: { flexDirection: "row" as const, justifyContent: "space-between" as const, alignItems: "center" as const },
  dividendDateBox: { flexDirection: "row" as const, alignItems: "center" as const, gap: 6 },
  dividendDate: { fontSize: 14 },
  dividendDropBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  dividendDropText: { fontSize: 12 },
  dividendDetails: { gap: 2 },
  dividendLabel: { fontSize: 12 },
  disclaimerBox: { flexDirection: "row" as const, gap: 8, marginTop: 16, padding: 12, borderRadius: 10, borderWidth: 1 },
  disclaimerTitle: { fontSize: 11, marginBottom: 4 },
  disclaimerText: { fontSize: 10, lineHeight: 14 },
});
