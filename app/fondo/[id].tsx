import React from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Platform,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { Ionicons, Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { getRiskFromRent, getRiskColor, formatRent, getRentColor } from "@/lib/fondos-data";
import { useFondos } from "@/lib/fondos-context";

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

function RentCard({
  label,
  value,
  isDark,
  bgColor,
}: {
  label: string;
  value: number | null;
  isDark: boolean;
  bgColor: string;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
  return (
    <View style={[styles.statCard, { backgroundColor: bgColor }]}>
      <Text style={[styles.statLabel, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
        {label}
      </Text>
      <Text
        style={[
          styles.statValue,
          { color: getRentColor(value, isDark), fontFamily: "Inter_700Bold" },
        ]}
      >
        {formatRent(value)}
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

  const { fondos } = useFondos();
  const fondo = fondos.find((f) => f.id === id);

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

  const riesgo = getRiskFromRent(fondo);
  const isPositive1a = fondo.rentNominal1a !== null && fondo.rentNominal1a >= 0;
  const isPositive3a = fondo.rentNominal3a !== null && fondo.rentNominal3a >= 0;
  const isPositive5a = fondo.rentNominal5a !== null && fondo.rentNominal5a >= 0;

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
              <Text style={[styles.rentValue, { color: getRentColor(fondo.rentNominal1a, true), fontFamily: "Inter_700Bold" }]}>
                {formatRent(fondo.rentNominal1a)}
              </Text>
              <Text style={[styles.rentPeriod, { fontFamily: "Inter_400Regular" }]}>1 Ano</Text>
            </View>
            <View style={[styles.rentDivider]} />
            <View style={styles.rentItem}>
              <Text style={[styles.rentValue, { color: getRentColor(fondo.rentNominal3a, true), fontFamily: "Inter_700Bold" }]}>
                {formatRent(fondo.rentNominal3a)}
              </Text>
              <Text style={[styles.rentPeriod, { fontFamily: "Inter_400Regular" }]}>3 Anos</Text>
            </View>
            <View style={[styles.rentDivider]} />
            <View style={styles.rentItem}>
              <Text style={[styles.rentValue, { color: getRentColor(fondo.rentNominal5a, true), fontFamily: "Inter_700Bold" }]}>
                {formatRent(fondo.rentNominal5a)}
              </Text>
              <Text style={[styles.rentPeriod, { fontFamily: "Inter_400Regular" }]}>5 Anos</Text>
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
            <Feather name="file-text" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Ficha Tecnica
            </Text>
          </View>
          <InfoRow label="AGF" value={fondo.agf} isDark={isDark} />
          <InfoRow label="Serie" value={fondo.serie} isDark={isDark} />
          <InfoRow label="Clase Inversionista" value={fondo.claseInversionista} isDark={isDark} />
          <InfoRow label="Categoria" value={fondo.categoriaDetalle} isDark={isDark} />
          <InfoRow label="Tipo" value={fondo.categoria} isDark={isDark} />
          <InfoRow
            label="Nivel de Riesgo"
            value={riesgo}
            valueColor={getRiskColor(riesgo, isDark)}
            isDark={isDark}
          />
          <InfoRow label="Serie Digital" value={fondo.serieDigital ? "Si" : "No"} isDark={isDark} />
          <InfoRow label="Codigo RUN" value={String(fondo.foRun)} isDark={isDark} />
          <InfoRow label="Fecha Reporte" value={
            fondo.fechaReporte
              ? `${fondo.fechaReporte.slice(6,8)}/${fondo.fechaReporte.slice(4,6)}/${fondo.fechaReporte.slice(0,4)}`
              : "N/D"
          } isDark={isDark} />
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="stats-chart" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Rentabilidad Nominal
            </Text>
          </View>
          <View style={styles.statsGrid}>
            <RentCard
              label="1 Ano"
              value={fondo.rentNominal1a}
              isDark={isDark}
              bgColor={isDark ? "rgba(16, 185, 129, 0.08)" : "#F0FDF4"}
            />
            <RentCard
              label="3 Anos"
              value={fondo.rentNominal3a}
              isDark={isDark}
              bgColor={isDark ? "rgba(59, 130, 246, 0.08)" : "#EFF6FF"}
            />
            <RentCard
              label="5 Anos"
              value={fondo.rentNominal5a}
              isDark={isDark}
              bgColor={isDark ? "rgba(251, 191, 36, 0.08)" : "#FFFBEB"}
            />
            <RentCard
              label="10 Anos"
              value={fondo.rentNominal10a}
              isDark={isDark}
              bgColor={isDark ? "rgba(168, 85, 247, 0.08)" : "#FAF5FF"}
            />
          </View>
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="shield-checkmark" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Rentabilidad Real (descontando inflacion)
            </Text>
          </View>
          <View style={styles.statsGrid}>
            <RentCard
              label="1 Ano Real"
              value={fondo.rentReal1a}
              isDark={isDark}
              bgColor={isDark ? "rgba(16, 185, 129, 0.06)" : "#F0FDF4"}
            />
            <RentCard
              label="3 Anos Real"
              value={fondo.rentReal3a}
              isDark={isDark}
              bgColor={isDark ? "rgba(59, 130, 246, 0.06)" : "#EFF6FF"}
            />
            <RentCard
              label="5 Anos Real"
              value={fondo.rentReal5a}
              isDark={isDark}
              bgColor={isDark ? "rgba(251, 191, 36, 0.06)" : "#FFFBEB"}
            />
            <RentCard
              label="10 Anos Real"
              value={fondo.rentReal10a}
              isDark={isDark}
              bgColor={isDark ? "rgba(168, 85, 247, 0.06)" : "#FAF5FF"}
            />
          </View>
        </View>

        <View style={[styles.cmfBadge, { backgroundColor: isDark ? Colors.navyLight : "#F1F5F9" }]}>
          <Ionicons name="shield-checkmark" size={16} color={Colors.emerald} />
          <Text style={[styles.cmfText, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
            Datos oficiales de la CMF Chile
          </Text>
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
  fondoNameLarge: { fontSize: 22, color: "#FFFFFF", letterSpacing: -0.5, marginBottom: 16 },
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
  sectionTitle: { fontSize: 16, flex: 1 },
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
});
