import React, { useState } from "react";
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
import { getRiskFromRent, getRiskColor, formatRent, getRentColor, formatTac, type CMFFondo, type FondoAgrupado } from "@/lib/fondos-data";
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
  field: "rentNominal1a" | "rentNominal3a" | "rentNominal5a" | "rentNominal10a" | "rentReal1a" | "rentReal3a" | "rentReal5a" | "rentReal10a";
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
          >
            {formatRent(s[field])}
          </Text>
        </View>
      ))}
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

  const { fondosAgrupados } = useFondos();
  const fondo = fondosAgrupados.find((f) => String(f.foRun) === id);
  const [selectedSerieIdx, setSelectedSerieIdx] = useState(0);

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
          <Text style={[styles.fondoCategoria, { fontFamily: "Inter_400Regular" }]}>
            {fondo.categoriaDetalle}
          </Text>
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 40 }]}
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
              Ficha - Serie {selectedSerie.serie}
            </Text>
          </View>
          <InfoRow label="AGF" value={selectedSerie.agf} isDark={isDark} />
          <InfoRow label="Serie" value={selectedSerie.serie} isDark={isDark} />
          <InfoRow label="Clase Inversionista" value={selectedSerie.claseInversionista} isDark={isDark} />
          <InfoRow label="Categoria" value={selectedSerie.categoriaDetalle} isDark={isDark} />
          <InfoRow label="Tipo" value={selectedSerie.categoria} isDark={isDark} />
          <InfoRow
            label="Nivel de Riesgo"
            value={riesgo}
            valueColor={getRiskColor(riesgo, isDark)}
            isDark={isDark}
          />
          <InfoRow
            label="TAC"
            value={selectedSerie.tac !== null ? formatTac(selectedSerie.tac) : "N/D"}
            valueColor={selectedSerie.tac !== null ? (isDark ? "#FBBF24" : "#D97706") : undefined}
            isDark={isDark}
          />
          <InfoRow label="Serie Digital" value={selectedSerie.serieDigital ? "Si" : "No"} isDark={isDark} />
          <InfoRow label="Codigo RUN" value={String(selectedSerie.foRun)} isDark={isDark} />
          <InfoRow label="Fecha Reporte" value={
            selectedSerie.fechaReporte
              ? `${selectedSerie.fechaReporte.slice(6,8)}/${selectedSerie.fechaReporte.slice(4,6)}/${selectedSerie.fechaReporte.slice(0,4)}`
              : "N/D"
          } isDark={isDark} />
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="stats-chart" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Rentabilidad por Serie
            </Text>
          </View>

          <View style={styles.rentTable}>
            <View style={[styles.rentTableRow, { borderBottomColor: colors.separator }]}>
              <View style={styles.rentTableLabel}>
                <Text style={[styles.rentTableHeaderText, { color: colors.textTertiary, fontFamily: "Inter_600SemiBold" }]}>
                  Periodo
                </Text>
              </View>
              {fondo.series.map((s) => (
                <View key={s.id} style={styles.rentTableCell}>
                  <Text style={[styles.rentTableHeaderText, { color: Colors.emerald, fontFamily: "Inter_600SemiBold" }]}>
                    {s.serie}
                  </Text>
                  <Text style={[styles.rentTableClase, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
                    {s.claseInversionista.length > 8 ? s.claseInversionista.slice(0, 8) + ".." : s.claseInversionista}
                  </Text>
                </View>
              ))}
            </View>
            <View
              style={[
                styles.rentTableRow,
                {
                  backgroundColor: isDark ? "rgba(251, 191, 36, 0.06)" : "rgba(251, 191, 36, 0.04)",
                  borderBottomColor: colors.separator,
                },
              ]}
            >
              <View style={styles.rentTableLabel}>
                <Text style={[styles.rentTableLabelText, { color: isDark ? "#FBBF24" : "#D97706", fontFamily: "Inter_600SemiBold" }]}>
                  TAC
                </Text>
              </View>
              {fondo.series.map((s) => (
                <View key={s.id} style={styles.rentTableCell}>
                  <Text
                    style={[
                      styles.rentTableValue,
                      {
                        color: isDark ? "#FBBF24" : "#D97706",
                        fontFamily: "Inter_600SemiBold",
                      },
                    ]}
                  >
                    {formatTac(s.tac)}
                  </Text>
                </View>
              ))}
            </View>
            <RentRow label="1 Ano" series={fondo.series} isDark={isDark} field="rentNominal1a" isHighlight />
            <RentRow label="3 Anos" series={fondo.series} isDark={isDark} field="rentNominal3a" isHighlight />
            <RentRow label="5 Anos" series={fondo.series} isDark={isDark} field="rentNominal5a" />
            <RentRow label="10 Anos" series={fondo.series} isDark={isDark} field="rentNominal10a" />
          </View>
        </View>

        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="shield-checkmark" size={18} color={Colors.emerald} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Rentabilidad Real por Serie
            </Text>
          </View>

          <View style={styles.rentTable}>
            <View style={[styles.rentTableRow, { borderBottomColor: colors.separator }]}>
              <View style={styles.rentTableLabel}>
                <Text style={[styles.rentTableHeaderText, { color: colors.textTertiary, fontFamily: "Inter_600SemiBold" }]}>
                  Periodo
                </Text>
              </View>
              {fondo.series.map((s) => (
                <View key={s.id} style={styles.rentTableCell}>
                  <Text style={[styles.rentTableHeaderText, { color: Colors.emerald, fontFamily: "Inter_600SemiBold" }]}>
                    {s.serie}
                  </Text>
                </View>
              ))}
            </View>
            <RentRow label="1 Ano" series={fondo.series} isDark={isDark} field="rentReal1a" isHighlight />
            <RentRow label="3 Anos" series={fondo.series} isDark={isDark} field="rentReal3a" isHighlight />
            <RentRow label="5 Anos" series={fondo.series} isDark={isDark} field="rentReal5a" />
            <RentRow label="10 Anos" series={fondo.series} isDark={isDark} field="rentReal10a" />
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
  rentTable: {},
  rentTableRow: {
    flexDirection: "row",
    paddingVertical: 12,
    borderBottomWidth: 1,
    alignItems: "center",
  },
  rentTableLabel: { width: 70 },
  rentTableLabelText: { fontSize: 12 },
  rentTableHeaderText: { fontSize: 12, textAlign: "center" as const },
  rentTableClase: { fontSize: 9, textAlign: "center" as const, marginTop: 2 },
  rentTableCell: { flex: 1, alignItems: "center" },
  rentTableValue: { fontSize: 13, textAlign: "center" as const },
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
