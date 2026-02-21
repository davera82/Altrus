import React, { useState, useMemo } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Platform,
  useColorScheme,
  Modal,
  FlatList,
  TextInput,
  TouchableOpacity,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { getRiskFromRent, getRiskColor, formatRent, getRentColor, formatTac, formatVolatilidad, formatSrri, getSrriColor, getSrriLabel, formatPatrimonio, getSharpeColor, type FondoAgrupado } from "@/lib/fondos-data";
import { useFondos } from "@/lib/fondos-context";

function CompareRow({
  label,
  values,
  isDark,
  isHighlight,
  formatter,
}: {
  label: string;
  values: (string | number | null)[];
  isDark: boolean;
  isHighlight?: boolean;
  formatter?: (v: string | number | null) => { text: string; color?: string };
}) {
  const colors = isDark ? Colors.dark : Colors.light;

  return (
    <View
      style={[
        styles.compareRow,
        {
          backgroundColor: isHighlight
            ? isDark
              ? "rgba(16, 185, 129, 0.06)"
              : "rgba(16, 185, 129, 0.04)"
            : "transparent",
          borderBottomColor: colors.separator,
        },
      ]}
    >
      <View style={styles.compareLabel}>
        <Text style={[styles.compareLabelText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
          {label}
        </Text>
      </View>
      {values.map((val, i) => {
        const formatted = formatter ? formatter(val) : { text: val !== null ? String(val) : "N/D" };
        return (
          <View key={i} style={styles.compareValue}>
            <Text
              style={[
                styles.compareValueText,
                {
                  color: formatted.color || colors.text,
                  fontFamily: "Inter_600SemiBold",
                },
              ]}
              numberOfLines={2}
            >
              {formatted.text}
            </Text>
          </View>
        );
      })}
      {values.length < 3 &&
        Array.from({ length: 3 - values.length }).map((_, i) => (
          <View key={`empty-${i}`} style={styles.compareValue}>
            <Text style={[styles.compareValueText, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
              --
            </Text>
          </View>
        ))}
    </View>
  );
}

export default function ComparadorScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<FondoAgrupado[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalSearch, setModalSearch] = useState("");
  const webTopPadding = Platform.OS === "web" ? 67 : 0;

  const { fondosAgrupados } = useFondos();

  const availableFondos = useMemo(
    () =>
      fondosAgrupados.filter(
        (f) =>
          !selected.find((s) => s.foRun === f.foRun) &&
          (!modalSearch ||
            f.nombre.toLowerCase().includes(modalSearch.toLowerCase()) ||
            f.agf.toLowerCase().includes(modalSearch.toLowerCase()))
      ),
    [fondosAgrupados, selected, modalSearch]
  );

  const addFondo = (fondo: FondoAgrupado) => {
    if (selected.length < 3) {
      if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setSelected([...selected, fondo]);
      setModalVisible(false);
      setModalSearch("");
    }
  };

  const removeFondo = (foRun: number) => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelected(selected.filter((f) => f.foRun !== foRun));
  };

  const rentFormatter = (v: string | number | null) => {
    if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
    const num = Number(v);
    return {
      text: `${num >= 0 ? "+" : ""}${num.toFixed(2)}%`,
      color: num >= 0 ? colors.positive : colors.negative,
    };
  };

  const riskFormatter = (v: string | number | null) => ({
    text: String(v ?? "N/D"),
    color: getRiskColor(String(v), isDark),
  });

  const srriFormatter = (v: string | number | null) => {
    if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
    const num = Number(v);
    return { text: `${num}/7`, color: getSrriColor(num, isDark) };
  };

  const volFormatter = (v: string | number | null) => {
    if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
    return { text: `${Number(v).toFixed(2)}%`, color: getSrriColor(null, isDark) };
  };

  const rarFormatter = (v: string | number | null) => {
    if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
    const num = Number(v);
    return {
      text: num.toFixed(2),
      color: num >= 0 ? colors.positive : colors.negative,
    };
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={isDark ? [Colors.navy, Colors.deepBlue] : [Colors.deepBlue, "#0D1F3C"]}
        style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}
      >
        <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold" }]}>Comparador</Text>
        <Text style={[styles.headerSubtitle, { fontFamily: "Inter_400Regular" }]}>
          Selecciona hasta 3 fondos
        </Text>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.selectionArea}>
          {[0, 1, 2].map((idx) => {
            const fondo = selected[idx];
            return (
              <Pressable
                key={idx}
                testID={`slot-${idx}`}
                onPress={() => {
                  if (fondo) {
                    removeFondo(fondo.foRun);
                  } else if (selected.length < 3) {
                    setModalVisible(true);
                  }
                }}
                style={[
                  styles.slotCard,
                  {
                    backgroundColor: fondo ? colors.card : isDark ? Colors.navyLight : "#F1F5F9",
                    borderColor: fondo ? Colors.emerald : colors.cardBorder,
                    borderStyle: fondo ? "solid" as const : "dashed" as const,
                  },
                ]}
              >
                {fondo ? (
                  <>
                    <View style={styles.slotHeader}>
                      <Text
                        style={[styles.slotNombre, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}
                        numberOfLines={1}
                      >
                        {fondo.nombre}
                      </Text>
                      <Pressable onPress={() => removeFondo(fondo.foRun)} hitSlop={8}>
                        <Feather name="x-circle" size={18} color={colors.textTertiary} />
                      </Pressable>
                    </View>
                    <Text style={[styles.slotAgf, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
                      {fondo.agf} | {fondo.seriesCount} series
                    </Text>
                  </>
                ) : (
                  <View style={styles.slotEmpty}>
                    <Ionicons name="add-circle-outline" size={28} color={colors.textTertiary} />
                    <Text style={[styles.slotEmptyText, { color: colors.textTertiary, fontFamily: "Inter_500Medium" }]}>
                      Agregar fondo
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        {selected.length >= 2 && (
          <View style={[styles.tableContainer, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.tableHeader}>
              <View style={styles.compareLabel}>
                <Text style={[styles.tableHeaderText, { color: colors.textTertiary, fontFamily: "Inter_600SemiBold" }]}>
                  Metrica
                </Text>
              </View>
              {selected.map((f) => (
                <View key={f.foRun} style={styles.compareValue}>
                  <Text
                    style={[styles.tableHeaderText, { color: Colors.emerald, fontFamily: "Inter_600SemiBold" }]}
                    numberOfLines={1}
                  >
                    {f.nombre.length > 12 ? f.nombre.slice(0, 12) + "..." : f.nombre}
                  </Text>
                </View>
              ))}
              {selected.length < 3 &&
                Array.from({ length: 3 - selected.length }).map((_, i) => (
                  <View key={`empty-h-${i}`} style={styles.compareValue} />
                ))}
            </View>

            <CompareRow label="AGF" values={selected.map((f) => f.agf)} isDark={isDark} />
            <CompareRow label="Moneda" values={selected.map((f) => f.moneda)} isDark={isDark} />
            <CompareRow label="Categoria" values={selected.map((f) => f.categoriaDetalle)} isDark={isDark} />
            <CompareRow label="Series" values={selected.map((f) => f.series.map((s) => s.serie).join(", "))} isDark={isDark} />
            <CompareRow
              label="SRRI"
              values={selected.map((f) => f.bestSrri)}
              isDark={isDark}
              formatter={srriFormatter}
            />
            <CompareRow
              label="Riesgo"
              values={selected.map((f) => getRiskFromRent(f))}
              isDark={isDark}
              formatter={riskFormatter}
            />
            <CompareRow
              label="Volatilidad"
              values={selected.map((f) => {
                const vols = f.series.map((s) => s.volatilidad).filter((v): v is number => v !== null);
                return vols.length > 0 ? Math.max(...vols) : null;
              })}
              isDark={isDark}
              formatter={volFormatter}
            />
            <CompareRow
              label="RAR"
              values={selected.map((f) => {
                const rars = f.series.map((s) => s.indRarPond).filter((r): r is number => r !== null);
                return rars.length > 0 ? Math.max(...rars) : null;
              })}
              isDark={isDark}
              formatter={rarFormatter}
            />
            <CompareRow
              label="TAC (min)"
              values={selected.map((f) => {
                const tacs = f.series.map((s) => s.tac).filter((t): t is number => t !== null);
                return tacs.length > 0 ? Math.min(...tacs) : null;
              })}
              isDark={isDark}
              formatter={(v) => {
                if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
                return { text: formatTac(Number(v)), color: isDark ? "#FBBF24" : "#D97706" };
              }}
            />
            <CompareRow
              label="Patrimonio"
              values={selected.map((f) => f.patrimonio)}
              isDark={isDark}
              formatter={(v) => {
                if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
                return { text: formatPatrimonio(Number(v)), color: isDark ? "#60A5FA" : "#3B82F6" };
              }}
            />
            <CompareRow label="Benchmark" values={selected.map((f) => f.benchmark)} isDark={isDark} />
            <CompareRow
              label="Sharpe"
              values={selected.map((f) => f.consistencia.sharpe)}
              isDark={isDark}
              formatter={(v) => {
                if (v === null || v === undefined) return { text: "N/D", color: colors.textTertiary };
                return { text: Number(v).toFixed(2), color: getSharpeColor(Number(v), isDark) };
              }}
            />
            <CompareRow label="MTD" values={selected.map((f) => f.bestRentMtd)} isDark={isDark} formatter={rentFormatter} />
            <CompareRow label="3 Meses" values={selected.map((f) => f.bestRent3m)} isDark={isDark} formatter={rentFormatter} />
            <CompareRow label="6 Meses" values={selected.map((f) => f.bestRent6m)} isDark={isDark} formatter={rentFormatter} />
            <CompareRow label="YTD" values={selected.map((f) => f.bestRentYtd)} isDark={isDark} isHighlight formatter={rentFormatter} />
            <CompareRow label="Mejor 1A" values={selected.map((f) => f.bestRent1a)} isDark={isDark} isHighlight formatter={rentFormatter} />
            <CompareRow label="Mejor 3A" values={selected.map((f) => f.bestRent3a)} isDark={isDark} formatter={rentFormatter} />
            <CompareRow label="Mejor 5A" values={selected.map((f) => f.bestRent5a)} isDark={isDark} formatter={rentFormatter} />
          </View>
        )}

        {selected.length < 2 && (
          <View style={styles.instructionArea}>
            <Ionicons name="git-compare" size={48} color={colors.textTertiary} />
            <Text style={[styles.instructionText, { color: colors.textSecondary, fontFamily: "Inter_500Medium" }]}>
              Selecciona al menos 2 fondos para comparar
            </Text>
          </View>
        )}
      </ScrollView>

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.backgroundSecondary }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
                Seleccionar Fondo
              </Text>
              <Pressable onPress={() => { setModalVisible(false); setModalSearch(""); }} testID="modal-close">
                <Feather name="x" size={24} color={colors.text} />
              </Pressable>
            </View>
            <View
              style={[
                styles.modalSearch,
                { backgroundColor: colors.searchBg, borderColor: colors.searchBorder },
              ]}
            >
              <Feather name="search" size={16} color={colors.textTertiary} />
              <TextInput
                style={[styles.modalSearchInput, { color: colors.text, fontFamily: "Inter_400Regular" }]}
                placeholder="Buscar..."
                placeholderTextColor={colors.textTertiary}
                value={modalSearch}
                onChangeText={setModalSearch}
                testID="modal-search-input"
              />
            </View>
            <FlatList
              data={availableFondos}
              keyExtractor={(item) => String(item.foRun)}
              initialNumToRender={20}
              maxToRenderPerBatch={30}
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => addFondo(item)}
                  activeOpacity={0.6}
                  style={[
                    styles.modalItem,
                    { borderBottomColor: colors.separator },
                  ]}
                  testID={`modal-fund-${item.foRun}`}
                >
                  <View pointerEvents="none">
                    <Text style={[styles.modalItemName, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
                      {item.nombre}
                    </Text>
                    <Text style={[styles.modalItemAgf, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
                      {item.agf} - {item.moneda} - {item.categoria} - {item.seriesCount} series
                    </Text>
                  </View>
                  <Text
                    pointerEvents="none"
                    style={[
                      styles.modalItemRent,
                      {
                        color: getRentColor(item.bestRent1a, isDark),
                        fontFamily: "Inter_700Bold",
                      },
                    ]}
                  >
                    {formatRent(item.bestRent1a)}
                  </Text>
                </TouchableOpacity>
              )}
              showsVerticalScrollIndicator={false}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  headerTitle: { fontSize: 26, color: "#FFFFFF", letterSpacing: -0.5 },
  headerSubtitle: { fontSize: 14, color: "#94A3B8", marginTop: 4 },
  scrollContent: { paddingTop: 16 },
  selectionArea: { flexDirection: "row", paddingHorizontal: 16, gap: 10, marginBottom: 20 },
  slotCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 12,
    minHeight: 80,
    justifyContent: "center",
  },
  slotHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  slotNombre: { fontSize: 13, flex: 1, marginRight: 4 },
  slotAgf: { fontSize: 11, marginTop: 4 },
  slotEmpty: { alignItems: "center", gap: 6 },
  slotEmptyText: { fontSize: 12, textAlign: "center" as const },
  tableContainer: { marginHorizontal: 16, borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  tableHeader: {
    flexDirection: "row",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.1)",
  },
  tableHeaderText: { fontSize: 11, textAlign: "center" as const },
  compareRow: { flexDirection: "row", paddingVertical: 12, paddingHorizontal: 12, borderBottomWidth: 1 },
  compareLabel: { width: 80, justifyContent: "center" },
  compareLabelText: { fontSize: 12 },
  compareValue: { flex: 1, justifyContent: "center", alignItems: "center" },
  compareValueText: { fontSize: 12, textAlign: "center" as const },
  instructionArea: { alignItems: "center", paddingTop: 60, gap: 16 },
  instructionText: { fontSize: 15, textAlign: "center" as const, paddingHorizontal: 40 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalContent: { height: "75%", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8 },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#94A3B8",
    alignSelf: "center",
    marginBottom: 8,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  modalTitle: { fontSize: 20 },
  modalSearch: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 20,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
    marginBottom: 8,
  },
  modalSearchInput: { flex: 1, fontSize: 14, height: 40 },
  modalItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalItemName: { fontSize: 14 },
  modalItemAgf: { fontSize: 12, marginTop: 2 },
  modalItemRent: { fontSize: 15 },
});
