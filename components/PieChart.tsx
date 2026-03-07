import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Path, G } from "react-native-svg";

interface PieSlice {
  label: string;
  value: number;
  pct: number;
}

interface PieChartProps {
  data: PieSlice[];
  size?: number;
  title?: string;
  isDark: boolean;
  colors?: string[];
  compact?: boolean;
}

const CHART_COLORS = [
  "#1A73E8", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6",
  "#EC4899", "#14B8A6", "#F97316", "#6366F1", "#84CC16",
  "#06B6D4", "#D946EF", "#A3E635", "#FB923C",
];

function polarToCartesian(cx: number, cy: number, r: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const sweep = endAngle - startAngle;
  if (sweep >= 359.99) {
    const mid = startAngle + sweep / 2;
    const s1 = polarToCartesian(cx, cy, r, startAngle);
    const m1 = polarToCartesian(cx, cy, r, mid);
    const e1 = polarToCartesian(cx, cy, r, endAngle - 0.01);
    return `M ${s1.x} ${s1.y} A ${r} ${r} 0 0 1 ${m1.x} ${m1.y} A ${r} ${r} 0 0 1 ${e1.x} ${e1.y} Z`;
  }
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y} Z`;
}

export default function PieChart({ data, size: sizeProp, title, isDark, colors: customColors, compact }: PieChartProps) {
  const size = compact ? 80 : (sizeProp ?? 140);
  const palette = customColors || CHART_COLORS;
  const filteredData = data.filter(d => d.pct > 0);

  if (filteredData.length === 0) return null;

  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 4;

  let currentAngle = 0;
  const slices = filteredData.map((d, i) => {
    const sweep = (d.pct / 100) * 360;
    const start = currentAngle;
    currentAngle += sweep;
    return {
      ...d,
      color: palette[i % palette.length],
      path: arcPath(cx, cy, r, start, start + sweep),
    };
  });

  const textColor = isDark ? "#E2E8F0" : "#1E293B";
  const secondaryColor = isDark ? "#94A3B8" : "#64748B";

  if (compact) {
    return (
      <View style={styles.compactContainer}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <G>
            {slices.map((s, i) => (
              <Path key={i} d={s.path} fill={s.color} strokeWidth={0.5} stroke={isDark ? "#0F172A" : "#FFFFFF"} />
            ))}
          </G>
        </Svg>
        <View style={styles.compactLegend}>
          {slices.slice(0, 4).map((s, i) => (
            <View key={i} style={styles.compactLegendItem}>
              <View style={[styles.compactDot, { backgroundColor: s.color }]} />
              <Text style={[styles.compactLabel, { color: secondaryColor, fontFamily: "Inter_400Regular" }]} numberOfLines={1}>
                {s.label.length > 12 ? s.label.slice(0, 12) + ".." : s.label} {s.pct}%
              </Text>
            </View>
          ))}
          {slices.length > 4 && (
            <Text style={[styles.compactLabel, { color: secondaryColor, fontFamily: "Inter_400Regular" }]}>
              +{slices.length - 4} mas
            </Text>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {title && (
        <Text style={[styles.title, { color: textColor, fontFamily: "Inter_600SemiBold" }]}>{title}</Text>
      )}
      <View style={styles.chartRow}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <G>
            {slices.map((s, i) => (
              <Path key={i} d={s.path} fill={s.color} strokeWidth={1} stroke={isDark ? "#0F172A" : "#FFFFFF"} />
            ))}
          </G>
        </Svg>
        <View style={styles.legend}>
          {slices.map((s, i) => (
            <View key={i} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: s.color }]} />
              <Text style={[styles.legendLabel, { color: secondaryColor, fontFamily: "Inter_400Regular" }]} numberOfLines={1}>
                {s.label}
              </Text>
              <Text style={[styles.legendPct, { color: textColor, fontFamily: "Inter_600SemiBold" }]}>
                {s.pct}%
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 12,
  },
  title: {
    fontSize: 13,
    marginBottom: 8,
  },
  chartRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  legend: {
    flex: 1,
    gap: 4,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    fontSize: 11,
    flex: 1,
  },
  legendPct: {
    fontSize: 11,
    minWidth: 36,
    textAlign: "right",
  },
  compactContainer: {
    alignItems: "center",
    marginTop: 6,
    gap: 6,
  },
  compactLegend: {
    gap: 2,
  },
  compactLegendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  compactDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  compactLabel: {
    fontSize: 9,
  },
});
