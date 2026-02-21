import React, { useState, useCallback } from "react";
import {
  StyleSheet,
  Text,
  View,
  FlatList,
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

interface MarketQuote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  type: "index" | "currency" | "commodity" | "crypto";
}

interface MarketData {
  quotes: MarketQuote[];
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

type MarketFilter = "all" | "index" | "currency" | "commodity" | "crypto";

const FILTER_LABELS: { key: MarketFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "index", label: "Indices" },
  { key: "currency", label: "Divisas" },
  { key: "commodity", label: "Materias P." },
  { key: "crypto", label: "Crypto" },
];

function getQuoteIcon(type: string): string {
  switch (type) {
    case "index": return "trending-up";
    case "currency": return "cash-outline";
    case "commodity": return "cube-outline";
    case "crypto": return "logo-bitcoin";
    default: return "stats-chart";
  }
}

function formatPrice(price: number, currency: string, type: string): string {
  if (type === "currency") {
    return `$${price.toFixed(2)}`;
  }
  if (type === "crypto") {
    return `$${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (type === "commodity") {
    return `$${price.toFixed(2)}`;
  }
  return price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

const QuoteCard = React.memo(({ quote, colors, isDark }: { quote: MarketQuote; colors: any; isDark: boolean }) => {
  const isPositive = quote.change >= 0;
  const changeColor = isPositive ? colors.positive : colors.negative;
  const changeBg = isPositive
    ? (isDark ? "rgba(16,185,129,0.15)" : "rgba(16,185,129,0.1)")
    : (isDark ? "rgba(239,68,68,0.15)" : "rgba(239,68,68,0.1)");

  return (
    <View style={[styles.quoteCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
      <View style={styles.quoteLeft}>
        <View style={[styles.quoteIconWrap, { backgroundColor: isDark ? "rgba(16,185,129,0.15)" : "rgba(16,185,129,0.08)" }]}>
          <Ionicons name={getQuoteIcon(quote.type) as any} size={16} color={colors.tint} />
        </View>
        <View style={styles.quoteInfo}>
          <Text style={[styles.quoteName, { color: colors.text }]} numberOfLines={1}>{quote.name}</Text>
          <Text style={[styles.quoteSymbol, { color: colors.textTertiary }]}>{quote.symbol}</Text>
        </View>
      </View>
      <View style={styles.quoteRight}>
        <Text style={[styles.quotePrice, { color: colors.text }]}>{formatPrice(quote.price, quote.currency, quote.type)}</Text>
        <View style={[styles.changeBadge, { backgroundColor: changeBg }]}>
          <Ionicons name={isPositive ? "caret-up" : "caret-down"} size={10} color={changeColor} />
          <Text style={[styles.changeText, { color: changeColor }]}>
            {isPositive ? "+" : ""}{quote.changePercent.toFixed(2)}%
          </Text>
        </View>
      </View>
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

  const categoryColor = item.category === "Mercados" ? colors.tint : colors.accent;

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
        <Text style={[styles.sourceName, { color: colors.textSecondary }]}>{item.source}</Text>
        <Text style={[styles.newsTime, { color: colors.textTertiary }]}>{formatTimeAgo(item.pubDate)}</Text>
      </View>
      <Text style={[styles.newsTitle, { color: colors.text }]} numberOfLines={3}>{item.title}</Text>
      {item.description ? (
        <Text style={[styles.newsDesc, { color: colors.textSecondary }]} numberOfLines={2}>{item.description}</Text>
      ) : null}
      <View style={styles.newsFooter}>
        <View style={[styles.newsCategoryBadge, { backgroundColor: `${categoryColor}15` }]}>
          <Text style={[styles.newsCategoryText, { color: categoryColor }]}>{item.category}</Text>
        </View>
        <Ionicons name="open-outline" size={14} color={colors.textTertiary} />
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
  const [filter, setFilter] = useState<MarketFilter>("all");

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

  const filteredQuotes = (marketData?.quotes || []).filter(
    (q) => filter === "all" || q.type === filter
  );

  const lastUpdateTime = marketData?.lastUpdate
    ? formatTimeAgo(marketData.lastUpdate)
    : "";

  const renderHeader = () => (
    <View>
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

      <View style={[styles.filterRow, { backgroundColor: colors.background }]}>
        {FILTER_LABELS.map((f) => (
          <Pressable
            key={f.key}
            style={[
              styles.filterChip,
              {
                backgroundColor: filter === f.key ? colors.chipBgActive : colors.chipBg,
              },
            ]}
            onPress={() => {
              setFilter(f.key);
              if (Platform.OS !== "web") Haptics.selectionAsync();
            }}
          >
            <Text
              style={[
                styles.filterChipText,
                { color: filter === f.key ? colors.chipTextActive : colors.chipText },
              ]}
            >
              {f.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {marketLoading && !marketData ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={colors.tint} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Cargando mercados...</Text>
        </View>
      ) : filteredQuotes.length === 0 ? (
        <View style={styles.loadingWrap}>
          <Ionicons name="cloud-offline-outline" size={32} color={colors.textTertiary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Sin datos disponibles</Text>
        </View>
      ) : (
        <View style={[styles.quotesContainer, { backgroundColor: colors.background }]}>
          {filteredQuotes.map((quote) => (
            <QuoteCard key={quote.symbol} quote={quote} colors={colors} isDark={isDark} />
          ))}
        </View>
      )}

      <View style={[styles.newsSectionHeader, { backgroundColor: colors.background }]}>
        <View style={styles.newsHeaderLeft}>
          <Ionicons name="newspaper-outline" size={20} color={colors.tint} />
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
      ) : null}
    </View>
  );

  const articles = newsData?.articles || [];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={articles}
        keyExtractor={(item, index) => `${item.source}-${index}`}
        renderItem={({ item }) => <NewsCard item={item} colors={colors} isDark={isDark} />}
        ListHeaderComponent={renderHeader()}
        ListEmptyComponent={
          !newsLoading ? (
            <View style={styles.emptyNews}>
              <Ionicons name="newspaper-outline" size={40} color={colors.textTertiary} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No hay noticias disponibles</Text>
            </View>
          ) : null
        }
        contentContainerStyle={{ paddingBottom: isWeb ? 34 + 84 : insets.bottom + 84 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.tint}
            colors={[colors.tint]}
          />
        }
        showsVerticalScrollIndicator={false}
      />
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
  filterRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
  },
  filterChipText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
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
  quotesContainer: {
    paddingHorizontal: 16,
    gap: 8,
    paddingBottom: 8,
  },
  quoteCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  quoteLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  quoteIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  quoteInfo: {
    flex: 1,
  },
  quoteName: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  quoteSymbol: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
  },
  quoteRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  quotePrice: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  changeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  changeText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  newsSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },
  newsHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  newsSectionTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  newsUpdateText: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  newsCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 14,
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
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  sourceIcon: {
    fontSize: 11,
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
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 21,
    marginBottom: 6,
  },
  newsDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 19,
    marginBottom: 8,
  },
  newsFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  newsCategoryBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
  },
  newsCategoryText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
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
});
