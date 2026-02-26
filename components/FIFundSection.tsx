import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";

interface TopIssuer {
  name: string;
  percentage: number;
  instrument: string;
}

interface FIPortfolioData {
  fund: {
    rut: string;
    name: string;
    administradora: string;
    tipo: string;
    currency: string;
  };
  market_data: {
    last_value_cuota: number;
    date: string;
    serie: string;
  };
  portfolio_summary: {
    top_issuers: TopIssuer[];
    asset_class_dist: Record<string, number>;
    total_instruments: number;
  };
}

const FEATURED_FI_RUTS = ["9280", "9300", "9600", "9800", "10400"];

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
};

function FIFundCard({ rut, isDark }: { rut: string; isDark: boolean }) {
  const colors = isDark ? Colors.dark : Colors.light;

  const query = useQuery<FIPortfolioData>({
    queryKey: ["/api/fi-portfolio", rut],
    staleTime: 1000 * 60 * 30,
    retry: 1,
  });

  if (query.isLoading) {
    return (
      <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <ActivityIndicator size="small" color={Colors.emerald} />
        <Text style={[s.smallText, { color: colors.textTertiary }]}>Cargando...</Text>
      </View>
    );
  }

  if (query.isError || !query.data) {
    return (
      <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <Ionicons name="cloud-offline-outline" size={20} color={colors.textTertiary} />
        <Text style={[s.smallText, { color: colors.textTertiary }]}>No disponible</Text>
      </View>
    );
  }

  const d = query.data;
  if (!d.fund || !d.market_data || !d.portfolio_summary) {
    return (
      <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <Text style={[s.smallText, { color: colors.textTertiary }]}>Datos incompletos</Text>
      </View>
    );
  }

  const issuers = (d.portfolio_summary.top_issuers || []).slice(0, 5);
  const assetDist = d.portfolio_summary.asset_class_dist || {};
  const entries = Object.entries(assetDist).sort(([, a], [, b]) => b - a);
  const total = entries.reduce((sum, [, v]) => sum + v, 0) || 1;
  const cuotaStr = d.market_data.last_value_cuota != null
    ? d.market_data.last_value_cuota.toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 4 })
    : "—";

  return (
    <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <View style={s.typeChip}>
            <Text style={s.typeText}>{d.fund.tipo || "FI"}</Text>
          </View>
          <Text style={[s.fundName, { color: colors.text }]} numberOfLines={2}>
            {d.fund.name}
          </Text>
          <Text style={[s.meta, { color: colors.textTertiary }]} numberOfLines={1}>
            {(d.fund.administradora || "").split(" ").slice(0, 3).join(" ")}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" as const }}>
          <Text style={[s.meta, { color: colors.textTertiary }]}>Valor Cuota</Text>
          <Text style={[s.cuotaVal, { color: Colors.emerald }]}>{"$" + cuotaStr}</Text>
          <Text style={[s.meta, { color: colors.textTertiary }]}>
            {d.market_data.date || ""}{d.market_data.serie ? (" · " + d.market_data.serie) : ""}
          </Text>
        </View>
      </View>

      <View style={[s.line, { backgroundColor: colors.separator }]} />

      <View>
        <Text style={[s.label, { color: colors.textSecondary }]}>Distribución por Activo</Text>
        <View style={s.bar}>
          {entries.map(([k, v]) => {
            const w = Math.round((v / total) * 100);
            return <View key={k} style={{ width: w + "%", height: 8, backgroundColor: ASSET_COLORS[k] || "#64748B" }} />;
          })}
        </View>
        <View style={s.legend}>
          {entries.slice(0, 5).map(([k, v]) => (
            <View key={k} style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: ASSET_COLORS[k] || "#64748B" }]} />
              <Text style={[s.legendText, { color: colors.textSecondary }]}>
                {k + " " + v.toFixed(1) + "%"}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={[s.line, { backgroundColor: colors.separator }]} />

      <View>
        <Text style={[s.label, { color: colors.textSecondary }]}>Top Emisores</Text>
        {issuers.map((iss: TopIssuer, idx: number) => (
          <View key={String(idx)} style={s.issuerRow}>
            <Text style={[s.issuerRank, { color: idx < 3 ? Colors.emerald : colors.textTertiary }]}>
              {String(idx + 1)}
            </Text>
            <Text style={[s.issuerName, { color: colors.text }]} numberOfLines={1}>
              {iss.name}
            </Text>
            <View style={[s.instrBadge, { backgroundColor: isDark ? "rgba(59,130,246,0.15)" : "rgba(59,130,246,0.08)" }]}>
              <Text style={[s.instrText, { color: isDark ? "#60A5FA" : "#3B82F6" }]}>
                {iss.instrument}
              </Text>
            </View>
            <Text style={[s.issuerPct, { color: colors.text }]}>
              {iss.percentage.toFixed(1) + "%"}
            </Text>
          </View>
        ))}
      </View>

      <View style={s.chips}>
        <View style={[s.chip, { backgroundColor: isDark ? "rgba(16,185,129,0.1)" : "rgba(16,185,129,0.06)" }]}>
          <Ionicons name="pie-chart-outline" size={11} color={Colors.emerald} />
          <Text style={[s.chipText, { color: Colors.emerald }]}>
            {String(d.portfolio_summary.total_instruments) + " instrumentos"}
          </Text>
        </View>
        <View style={[s.chip, { backgroundColor: isDark ? "rgba(148,163,184,0.1)" : "rgba(148,163,184,0.06)" }]}>
          <Text style={[s.chipText, { color: colors.textTertiary }]}>{d.fund.currency}</Text>
        </View>
        <View style={[s.chip, { backgroundColor: isDark ? "rgba(148,163,184,0.1)" : "rgba(148,163,184,0.06)" }]}>
          <Text style={[s.chipText, { color: colors.textTertiary }]}>{"RUT " + d.fund.rut}</Text>
        </View>
      </View>
    </View>
  );
}

export default function FIFundSection({ isDark }: { isDark: boolean }) {
  const colors = isDark ? Colors.dark : Colors.light;

  return (
    <View style={[s.section, { backgroundColor: colors.background }]}>
      <View style={s.sectionHeader}>
        <Ionicons name="business" size={20} color={Colors.accent} />
        <Text style={[s.sectionTitle, { color: colors.text }]}>Fondos de Inversión</Text>
        <Text style={[s.badge, { color: colors.textTertiary }]}>CMF</Text>
      </View>
      <Text style={[s.subtitle, { color: colors.textTertiary }]}>
        Datos en tiempo real desde la CMF
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.scroll}
      >
        {FEATURED_FI_RUTS.map((rut) => (
          <FIFundCard key={rut} rut={rut} isDark={isDark} />
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  section: { paddingTop: 20, paddingBottom: 4 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, marginBottom: 4 },
  sectionTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  badge: { fontSize: 11, fontFamily: "Inter_500Medium", marginLeft: "auto" },
  subtitle: { fontSize: 12, fontFamily: "Inter_400Regular", paddingHorizontal: 20, marginBottom: 14 },
  scroll: { paddingHorizontal: 16, gap: 14 },
  card: { width: 300, borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  typeChip: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, backgroundColor: "rgba(59,130,246,0.1)", marginBottom: 6 },
  typeText: { fontSize: 10, fontFamily: "Inter_600SemiBold", color: "#3B82F6" },
  fundName: { fontSize: 14, fontFamily: "Inter_600SemiBold", lineHeight: 18 },
  meta: { fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 2 },
  cuotaVal: { fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 2 },
  line: { height: 1 },
  label: { fontSize: 11, fontFamily: "Inter_600SemiBold", marginBottom: 8 },
  bar: { flexDirection: "row", height: 8, borderRadius: 4, overflow: "hidden", marginBottom: 8 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 2 },
  legendText: { fontSize: 10, fontFamily: "Inter_500Medium" },
  issuerRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 },
  issuerRank: { width: 14, fontSize: 11, fontFamily: "Inter_700Bold", textAlign: "center" },
  issuerName: { flex: 1, fontSize: 12, fontFamily: "Inter_500Medium" },
  instrBadge: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3 },
  instrText: { fontSize: 9, fontFamily: "Inter_600SemiBold" },
  issuerPct: { width: 42, textAlign: "right", fontSize: 12, fontFamily: "Inter_600SemiBold" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  chipText: { fontSize: 10, fontFamily: "Inter_500Medium" },
  smallText: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 6 },
});
