import React, { useState, useCallback } from "react";
import { View, Text, StyleSheet, LayoutChangeEvent } from "react-native";
import Svg, { Path, Line, Rect, Defs, LinearGradient, Stop, Circle } from "react-native-svg";

interface DataPoint {
  date: string;
  cuota: number;
}

interface LineChartProps {
  data: DataPoint[];
  isDark: boolean;
  height?: number;
  lineColor?: string;
  baselineValue?: number;
}

export default function LineChart({
  data,
  isDark,
  height = 200,
  lineColor = "#1A73E8",
  baselineValue = 100,
}: LineChartProps) {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
  }, []);

  if (!data || data.length < 2) return null;

  const paddingLeft = 50;
  const paddingRight = 12;
  const paddingTop = 16;
  const paddingBottom = 36;
  const chartW = width - paddingLeft - paddingRight;
  const chartH = height - paddingTop - paddingBottom;

  if (chartW <= 0) {
    return <View onLayout={onLayout} style={{ height }} />;
  }

  const values = data.map((d) => d.cuota);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal || 1;
  const yPad = range * 0.08;
  const yMin = minVal - yPad;
  const yMax = maxVal + yPad;
  const yRange = yMax - yMin;

  const toX = (i: number) => paddingLeft + (i / (data.length - 1)) * chartW;
  const toY = (v: number) => paddingTop + (1 - (v - yMin) / yRange) * chartH;

  let linePath = `M ${toX(0)} ${toY(values[0])}`;
  for (let i = 1; i < data.length; i++) {
    linePath += ` L ${toX(i)} ${toY(values[i])}`;
  }

  const areaPath = linePath + ` L ${toX(data.length - 1)} ${toY(yMin)} L ${toX(0)} ${toY(yMin)} Z`;

  const gridColor = isDark ? "rgba(148,163,184,0.12)" : "rgba(148,163,184,0.25)";
  const textColor = isDark ? "#94A3B8" : "#64748B";

  const yTicks: number[] = [];
  const nTicks = 5;
  const step = yRange / (nTicks - 1);
  for (let i = 0; i < nTicks; i++) {
    yTicks.push(yMin + step * i);
  }

  const xLabelCount = Math.min(5, data.length);
  const xLabelIndices: number[] = [];
  for (let i = 0; i < xLabelCount; i++) {
    xLabelIndices.push(Math.round((i / (xLabelCount - 1)) * (data.length - 1)));
  }

  const formatDate = (dateStr: string) => {
    const [y, m] = dateStr.split("-");
    const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
    return `${months[parseInt(m, 10) - 1]} ${y.slice(2)}`;
  };

  const firstVal = values[0];
  const lastVal = values[values.length - 1];
  const totalReturn = ((lastVal - baselineValue) / baselineValue) * 100;
  const isPositive = lastVal >= firstVal;

  const baselineY = toY(baselineValue);
  const showBaseline =
    baselineValue >= yMin && baselineValue <= yMax;

  return (
    <View onLayout={onLayout} style={{ height }}>
      {width > 0 && (
        <>
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={lineColor} stopOpacity={isDark ? "0.25" : "0.15"} />
                <Stop offset="1" stopColor={lineColor} stopOpacity="0.01" />
              </LinearGradient>
            </Defs>

            {yTicks.map((tick, i) => (
              <Line
                key={`g-${i}`}
                x1={paddingLeft}
                y1={toY(tick)}
                x2={width - paddingRight}
                y2={toY(tick)}
                stroke={gridColor}
                strokeWidth={1}
              />
            ))}

            {showBaseline && (
              <Line
                x1={paddingLeft}
                y1={baselineY}
                x2={width - paddingRight}
                y2={baselineY}
                stroke={isDark ? "rgba(148,163,184,0.3)" : "rgba(100,116,139,0.3)"}
                strokeWidth={1}
                strokeDasharray="4,3"
              />
            )}

            <Path d={areaPath} fill="url(#areaGrad)" />
            <Path d={linePath} fill="none" stroke={lineColor} strokeWidth={2} strokeLinejoin="round" />

            <Circle cx={toX(data.length - 1)} cy={toY(lastVal)} r={3.5} fill={lineColor} />
          </Svg>

          <View style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}>
            {yTicks.map((tick, i) => (
              <Text
                key={`yl-${i}`}
                style={[
                  styles.yLabel,
                  { color: textColor, top: toY(tick) - 6, left: 2 },
                ]}
              >
                {tick.toFixed(tick >= 100 ? 0 : 1)}
              </Text>
            ))}

            {xLabelIndices.map((idx) => (
              <Text
                key={`xl-${idx}`}
                style={[
                  styles.xLabel,
                  {
                    color: textColor,
                    left: toX(idx) - 18,
                    top: height - paddingBottom + 8,
                  },
                ]}
              >
                {formatDate(data[idx].date)}
              </Text>
            ))}

            {showBaseline && (
              <Text
                style={[
                  styles.baselineLabel,
                  {
                    color: isDark ? "#64748B" : "#94A3B8",
                    top: baselineY - 14,
                    left: paddingLeft + 4,
                  },
                ]}
              >
                Base {baselineValue}
              </Text>
            )}
          </View>

          <View style={[styles.returnBadge, { backgroundColor: isPositive ? (isDark ? "rgba(26,115,232,0.12)" : "#ECFDF5") : (isDark ? "rgba(239,68,68,0.12)" : "#FEF2F2") }]}>
            <Text style={[styles.returnText, { color: isPositive ? "#1A73E8" : "#EF4444" }]}>
              {totalReturn >= 0 ? "+" : ""}{totalReturn.toFixed(2)}%
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  yLabel: { position: "absolute", fontSize: 9, fontFamily: "Inter_400Regular", width: 44, textAlign: "right" },
  xLabel: { position: "absolute", fontSize: 8, fontFamily: "Inter_400Regular", width: 40, textAlign: "center" },
  baselineLabel: { position: "absolute", fontSize: 7, fontFamily: "Inter_400Regular" },
  returnBadge: { position: "absolute", top: 4, right: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  returnText: { fontSize: 12, fontFamily: "Inter_700Bold" },
});
