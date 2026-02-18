import React, { useMemo } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Platform,
  useColorScheme,
  Dimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { Ionicons, Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { LineChart } from "react-native-chart-kit";
import Colors from "@/constants/colors";
import { getFondoById, getRiskColor, MESES } from "@/lib/fondos-data";

const screenWidth = Dimensions.get("window").width;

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

export default function FondoDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const webTopPadding = Platform.OS === "web" ? 67 : 0;

  const fondo = useMemo(() => getFondoById(id), [id]);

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

  const isPositive30d = fondo.rentabilidad30d >= 0;
  const isPositive1y = fondo.rentabilidad1y >= 0;
  const isPositiveYTD = fondo.rentabilidadYTD >= 0;

  const chartData = {
    labels: MESES,
    datasets: [
      {
        data: fondo.rentabilidadHistorica,
        color: () => Colors.emerald,
        strokeWidth: 2,
      },
    ],
  };

  const chartConfig = {
    backgroundGradientFrom: isDark ? Colors.navyLight : "#FFFFFF",
    backgroundGradientTo: isDark ? Colors.navyLight : "#FFFFFF",
    color: () => Colors.emerald,
    labelColor: () => (isDark ? "#94A3B8" : "#64748B"),
    strokeWidth: 2,
    decimalPlaces: 1,
    propsForDots: {
      r: "3",
      strokeWidth: "1",
      stroke: Colors.emeraldDark,
    },
    propsForBackgroundLines: {
      strokeDasharray: "4,4",
      stroke: isDark ? "#1E3050" : "#E2E8F0",
    },
    fillShadowGradientFrom: Colors.emerald,
    fillShadowGradientTo: isDark ? Colors.navyLight : "#FFFFFF",
    fillShadowGradientFromOpacity: 0.3,
    fillShadowGradientToOpacity: 0,
  };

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
          <View style={styles.agfTag}>
            <Text style={[styles.agfTagText, { fontFamily: "Inter_500Medium" }]}>{fondo.agf}</Text>
          </View>
          <Text style={[styles.fondoNameLarge, { fontFamily: "Inter_700Bold" }]}>
            {fondo.nombre}
          </Text>
          <View style={styles.rentRow}>
            <View style={styles.rentItem}>
              <Text style={[styles.rentValue, { color: isPositive30d ? "#34D399" : "#F87171", fontFamily: "Inter_700Bold" }]}>
                {isPositive30d ? "+" : ""}{fondo.rentabilidad30d.toFixed(2)}%
              </Text>
              <Text style={[styles.rentPeriod, { fontFamily: "Inter_400Regular" }]}>30 dias</Text>
            </View>
            <View style={[styles.rentDivider]} />
            <View style={styles.rentItem}>
              <Text style={[styles.rentValue, { color: isPositive1y ? "#34D399" : "#F87171", fontFamily: "Inter_700Bold" }]}>
                {isPositive1y ? "+" : ""}{fondo.rentabilidad1y.toFixed(2)}%
              </Text>
              <Text style={[styles.rentPeriod, { fontFamily: "Inter_400Regular" }]}>1 Ano</Text>
            </View>
            <View style={[styles.rentDivider]} />
            <View style={styles.rentItem}>
              <Text style={[styles.rentValue, { color: isPositiveYTD ? "#34D399" : "#F87171", fontFamily: "Inter_700Bold" }]}>
                {isPositiveYTD ? "+" : ""}{fondo.rentabilidadYTD.toFixed(2)}%
              </Text>
              <Text style={[styles.rentPeriod, { fontFamily: "Inter_400Regular" }]}>YTD</Text>
            </View>
          </View>
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Feather name="trending-up" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Rentabilidad Mensual
            </Text>
          </View>
          <View style={styles.chartContainer}>
            <LineChart
              data={chartData}
              width={screenWidth - 64}
              height={200}
              chartConfig={chartConfig}
              bezier
              style={styles.chart}
              withInnerLines
              withOuterLines={false}
              withVerticalLabels
              withHorizontalLabels
              fromZero={false}
              yAxisSuffix="%"
            />
          </View>
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Feather name="file-text" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Ficha Tecnica
            </Text>
          </View>
          <InfoRow label="AGF" value={fondo.agf} isDark={isDark} />
          <InfoRow label="Categoria" value={fondo.categoria} isDark={isDark} />
          <InfoRow label="TAC Anual" value={`${fondo.tac}%`} isDark={isDark} />
          <InfoRow
            label="Riesgo"
            value={fondo.riesgo}
            valueColor={getRiskColor(fondo.riesgo, isDark)}
            isDark={isDark}
          />
          <InfoRow
            label="Volatilidad Anual"
            value={`${fondo.volatilidadAnual}%`}
            valueColor={
              fondo.volatilidadAnual > 15
                ? colors.negative
                : fondo.volatilidadAnual > 8
                ? colors.warning
                : colors.positive
            }
            isDark={isDark}
          />
          <InfoRow label="Foco de Inversion" value={fondo.focoInversion} isDark={isDark} />
          <InfoRow label="Moneda" value={fondo.moneda} isDark={isDark} />
          <InfoRow label="Patrimonio" value={fondo.patrimonio} isDark={isDark} />
          <InfoRow label="Serie" value={fondo.serieDescripcion} isDark={isDark} />
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="stats-chart" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Resumen de Rentabilidad
            </Text>
          </View>
          <View style={styles.statsGrid}>
            <View style={[styles.statCard, { backgroundColor: isDark ? "rgba(16, 185, 129, 0.08)" : "#F0FDF4" }]}>
              <Text style={[styles.statLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                30 Dias
              </Text>
              <Text
                style={[
                  styles.statValue,
                  { color: isPositive30d ? colors.positive : colors.negative, fontFamily: "Inter_700Bold" },
                ]}
              >
                {isPositive30d ? "+" : ""}{fondo.rentabilidad30d.toFixed(2)}%
              </Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: isDark ? "rgba(59, 130, 246, 0.08)" : "#EFF6FF" }]}>
              <Text style={[styles.statLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                1 Ano
              </Text>
              <Text
                style={[
                  styles.statValue,
                  { color: isPositive1y ? colors.positive : colors.negative, fontFamily: "Inter_700Bold" },
                ]}
              >
                {isPositive1y ? "+" : ""}{fondo.rentabilidad1y.toFixed(2)}%
              </Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: isDark ? "rgba(251, 191, 36, 0.08)" : "#FFFBEB" }]}>
              <Text style={[styles.statLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                YTD
              </Text>
              <Text
                style={[
                  styles.statValue,
                  { color: isPositiveYTD ? colors.positive : colors.negative, fontFamily: "Inter_700Bold" },
                ]}
              >
                {isPositiveYTD ? "+" : ""}{fondo.rentabilidadYTD.toFixed(2)}%
              </Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: isDark ? "rgba(239, 68, 68, 0.08)" : "#FEF2F2" }]}>
              <Text style={[styles.statLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
                Volatilidad
              </Text>
              <Text style={[styles.statValue, { color: getRiskColor(fondo.riesgo, isDark), fontFamily: "Inter_700Bold" }]}>
                {fondo.volatilidadAnual}%
              </Text>
            </View>
          </View>
        </View>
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
  agfTag: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(16, 185, 129, 0.2)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 8,
  },
  agfTagText: { fontSize: 12, color: "#34D399" },
  fondoNameLarge: { fontSize: 24, color: "#FFFFFF", letterSpacing: -0.5, marginBottom: 16 },
  rentRow: { flexDirection: "row", alignItems: "center" },
  rentItem: { flex: 1, alignItems: "center" },
  rentValue: { fontSize: 20 },
  rentPeriod: { fontSize: 11, color: "#94A3B8", marginTop: 4 },
  rentDivider: { width: 1, height: 32, backgroundColor: "rgba(148, 163, 184, 0.2)" },
  scrollContent: { paddingTop: 16 },
  section: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 16 },
  chartContainer: { alignItems: "center", marginHorizontal: -8 },
  chart: { borderRadius: 12 },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  infoLabel: { fontSize: 13, flex: 1 },
  infoValue: { fontSize: 13, textAlign: "right" as const, flex: 1 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statCard: {
    width: "47%" as any,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    gap: 6,
  },
  statLabel: { fontSize: 12 },
  statValue: { fontSize: 20 },
  errorState: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  errorText: { fontSize: 16 },
  backButton: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  backButtonText: { fontSize: 15, color: "#FFFFFF" },
});
