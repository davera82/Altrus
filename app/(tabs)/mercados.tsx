import React, { useState, useCallback } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Platform,
  useColorScheme,
  ActivityIndicator,
  RefreshControl,
  Linking,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import DisclaimerBanner from "@/components/DisclaimerBanner";

interface MarketQuote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  type: string;
}

interface MarketSection {
  title: string;
  columns: string[];
  items: MarketQuote[];
}

interface MarketData {
  sections: MarketSection[];
  lastUpdate: string;
}

interface NewsItem {
  title: string;
  description: string;
  link: string;
  pubDate: string;
  source: string;
  sourceIcon: string;
  category: string;
}

interface NewsData {
  articles: NewsItem[];
  lastUpdate: string;
}

function formatTimeAgo(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Ahora";
    if (diffMins < 60) return `Hace ${diffMins}m`;
    if (diffHours < 24) return `Hace ${diffHours}h`;
    if (diffDays < 7) return `Hace ${diffDays}d`;
    return date.toLocaleDateString("es-CL", { day: "numeric", month: "short" });
  } catch {
    return "";
  }
}

function formatValue(price: number, type: string, currency: string): string {
  if (type === "indicator") {
    if (currency === "%") return `${price.toFixed(1)}%`;
    return price.toLocaleString("es-CL", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  if (type === "bond") {
    return price.toFixed(2);
  }
  if (type === "crypto") {
    return price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (type === "index") {
    return price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (type === "commodity") {
    return price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }
  return price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

function getSectionIcon(title: string): string {
  if (title.includes("Indicador")) return "flag-outline";
  if (title.includes("ndice")) return "trending-up";
  if (title.includes("Moneda")) return "cash-outline";
  if (title.includes("Commodit")) return "cube-outline";
  if (title.includes("Renta") || title.includes("Bono")) return "document-text-outline";
  if (title.includes("Cripto")) return "logo-bitcoin";
  return "stats-chart";
}

const SectionTable = React.memo(({ section, colors, isDark }: { section: MarketSection; colors: any; isDark: boolean }) => {
  const iconName = getSectionIcon(section.title);
  const hasVarColumn = section.columns[2] !== "";

  return (
    <View style={[styles.sectionContainer, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
      <View style={styles.sectionHeader}>
        <Ionicons name={iconName as any} size={16} color={colors.tint} />
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{section.title}</Text>
      </View>

      <View style={[styles.tableHeader, { borderBottomColor: colors.separator }]}>
        <Text style={[styles.colName, styles.colHeaderText, { color: colors.textTertiary }]}>{section.columns[0]}</Text>
        <Text style={[styles.colValue, styles.colHeaderText, { color: colors.textTertiary }]}>{section.columns[1]}</Text>
        {hasVarColumn && (
          <Text style={[styles.colVar, styles.colHeaderText, { color: colors.textTertiary }]}>{section.columns[2]}</Text>
        )}
      </View>

      {section.items.map((item, idx) => {
        const isPositive = item.changePercent > 0;
        const isNegative = item.changePercent < 0;
        const isZero = item.changePercent === 0;
        const varColor = isPositive ? colors.positive : isNegative ? colors.negative : colors.textSecondary;
        const isLast = idx === section.items.length - 1;

        return (
          <View
            key={item.symbol}
            style={[
              styles.tableRow,
              !isLast && { borderBottomColor: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)", borderBottomWidth: StyleSheet.hairlineWidth },
            ]}
          >
            <Text style={[styles.colName, styles.rowName, { color: colors.text }]} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={[styles.colValue, styles.rowValue, { color: colors.text }]}>
              {formatValue(item.price, item.type, item.currency)}
            </Text>
            {hasVarColumn && (
              <Text style={[styles.colVar, styles.rowVar, { color: varColor }]}>
                {item.type === "indicator" ? "" :
                  isZero ? "0,00" :
                  `${isPositive ? "+" : ""}${item.changePercent.toFixed(2)}`
                }
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
});

const NewsCard = React.memo(({ item, colors, isDark }: { item: NewsItem; colors: any; isDark: boolean }) => {
  const handlePress = useCallback(() => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    if (item.link) {
      Linking.openURL(item.link);
    }
  }, [item.link]);

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.newsCard,
        { backgroundColor: colors.card, borderColor: colors.cardBorder, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={styles.newsHeader}>
        <View style={[styles.sourceBadge, { backgroundColor: isDark ? "rgba(59,130,246,0.15)" : "rgba(59,130,246,0.08)" }]}>
          <Text style={[styles.sourceIcon, { color: colors.accent }]}>{item.sourceIcon}</Text>
        </View>
        <Text style={[styles.sourceName, { color: colors.textSecondary }]} numberOfLines={1}>{item.source}</Text>
        <Text style={[styles.newsTime, { color: colors.textTertiary }]}>{formatTimeAgo(item.pubDate)}</Text>
      </View>
      <Text style={[styles.newsTitle, { color: colors.text }]} numberOfLines={3}>{item.title}</Text>
      {item.description ? (
        <Text style={[styles.newsDesc, { color: colors.textSecondary }]} numberOfLines={2}>{item.description}</Text>
      ) : null}
      <View style={styles.newsFooter}>
        <Ionicons name="open-outline" size={13} color={colors.textTertiary} />
      </View>
    </Pressable>
  );
});

export default function MercadosScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";

  const { data: marketData, isLoading: marketLoading, refetch: refetchMarket } = useQuery<MarketData>({
    queryKey: ["/api/market"],
    staleTime: 1000 * 60 * 2,
    refetchInterval: 1000 * 60 * 5,
  });

  const { data: newsData, isLoading: newsLoading, refetch: refetchNews } = useQuery<NewsData>({
    queryKey: ["/api/news"],
    staleTime: 1000 * 60 * 5,
    refetchInterval: 1000 * 60 * 10,
  });

  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    await Promise.all([refetchMarket(), refetchNews()]);
    setRefreshing(false);
  }, [refetchMarket, refetchNews]);

  const lastUpdateTime = marketData?.lastUpdate
    ? formatTimeAgo(marketData.lastUpdate)
    : "";

  const sections = marketData?.sections || [];
  const articles = newsData?.articles || [];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: isWeb ? 34 + 84 : insets.bottom + 84 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.tint}
            colors={[colors.tint]}
          />
        }
      >
        <LinearGradient
          colors={isDark ? [Colors.navy, Colors.deepBlue] : [Colors.deepBlue, "#0F2645"]}
          style={[styles.header, { paddingTop: isWeb ? 67 + 16 : insets.top + 16 }]}
        >
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.headerTitle}>Mercados</Text>
              <Text style={styles.headerSubtitle}>Datos en tiempo real</Text>
            </View>
            {lastUpdateTime ? (
              <View style={styles.updateBadge}>
                <Ionicons name="sync" size={12} color="#94A3B8" />
                <Text style={styles.updateText}>{lastUpdateTime}</Text>
              </View>
            ) : null}
          </View>
        </LinearGradient>

        {marketLoading && !marketData ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.tint} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Cargando mercados...</Text>
          </View>
        ) : sections.length === 0 ? (
          <View style={styles.loadingWrap}>
            <Ionicons name="cloud-offline-outline" size={32} color={colors.textTertiary} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Sin datos disponibles</Text>
          </View>
        ) : (
          <View style={styles.sectionsContainer}>
            {sections.map((section) => (
              <SectionTable key={section.title} section={section} colors={colors} isDark={isDark} />
            ))}
          </View>
        )}

        <View style={[styles.newsSectionHeader, { backgroundColor: colors.background }]}>
          <View style={styles.newsHeaderLeft}>
            <Ionicons name="newspaper-outline" size={18} color={colors.tint} />
            <Text style={[styles.newsSectionTitle, { color: colors.text }]}>Noticias Financieras</Text>
          </View>
          {newsData?.lastUpdate ? (
            <Text style={[styles.newsUpdateText, { color: colors.textTertiary }]}>
              {formatTimeAgo(newsData.lastUpdate)}
            </Text>
          ) : null}
        </View>

        {newsLoading && !newsData ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.tint} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Cargando noticias...</Text>
          </View>
        ) : articles.length === 0 ? (
          <View style={styles.emptyNews}>
            <Ionicons name="newspaper-outline" size={40} color={colors.textTertiary} />
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No hay noticias disponibles</Text>
          </View>
        ) : (
          articles.map((item, index) => (
            <NewsCard key={`${item.source}-${index}`} item={item} colors={colors} isDark={isDark} />
          ))
        )}

        <View style={[styles.sourcesBox, { backgroundColor: isDark ? "rgba(148,163,184,0.06)" : "rgba(148,163,184,0.08)" }]}>
          <Ionicons name="information-circle-outline" size={13} color={colors.textTertiary} />
          <Text style={[styles.sourcesText, { color: colors.textTertiary }]}>
            Indicadores: mindicador.cl (Banco Central de Chile). Mercados internacionales: Yahoo Finance. Informacion referencial con delay, no constituye asesoria de inversion.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    color: "#FFFFFF",
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "#94A3B8",
  },
  updateBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    marginTop: 4,
  },
  updateText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: "#94A3B8",
  },
  loadingWrap: {
    alignItems: "center",
    paddingVertical: 30,
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  sectionsContainer: {
    paddingHorizontal: 12,
    paddingTop: 12,
    gap: 12,
  },
  sectionContainer: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  tableHeader: {
    flexDirection: "row",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  colHeaderText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    textTransform: "uppercase",
  },
  tableRow: {
    flexDirection: "row",
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: "center",
  },
  colName: {
    flex: 1.2,
  },
  colValue: {
    flex: 0.9,
    textAlign: "right",
  },
  colVar: {
    flex: 0.6,
    textAlign: "right",
  },
  rowName: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  rowValue: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  rowVar: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  newsSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 12,
  },
  newsHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  newsSectionTitle: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
  },
  newsUpdateText: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  newsCard: {
    marginHorizontal: 12,
    marginBottom: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  newsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  sourceBadge: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  sourceIcon: {
    fontSize: 10,
    fontFamily: "Inter_700Bold",
  },
  sourceName: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
  newsTime: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  newsTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 20,
    marginBottom: 6,
  },
  newsDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
    marginBottom: 8,
  },
  newsFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  emptyNews: {
    alignItems: "center",
    paddingVertical: 40,
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  sourcesBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginHorizontal: 12,
    marginTop: 16,
    marginBottom: 8,
    padding: 10,
    borderRadius: 10,
  },
  sourcesText: {
    flex: 1,
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    lineHeight: 14,
  },
});
