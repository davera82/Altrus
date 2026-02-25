import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  useColorScheme,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";

interface CalendarPickerProps {
  value: string;
  onChange: (date: string) => void;
  placeholder?: string;
  label?: string;
  minDate?: string;
  maxDate?: string;
}

const DAYS_ES = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sa", "Do"];
const MONTHS_ES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function pad(n: number) { return n < 10 ? `0${n}` : `${n}`; }

function getDaysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

function getFirstDayOfWeek(year: number, month: number) {
  const d = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return d === 0 ? 6 : d - 1;
}

export default function CalendarPicker({ value, onChange, placeholder, minDate, maxDate }: CalendarPickerProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const [visible, setVisible] = useState(false);

  const initial = value ? new Date(value + "T12:00:00") : new Date();
  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth());

  const days = useMemo(() => {
    const total = getDaysInMonth(viewYear, viewMonth);
    const firstDay = getFirstDayOfWeek(viewYear, viewMonth);
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= total; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrev = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(viewYear - 1); }
    else setViewMonth(viewMonth - 1);
  };

  const handleNext = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(viewYear + 1); }
    else setViewMonth(viewMonth + 1);
  };

  const handleSelect = (day: number) => {
    const dateStr = `${viewYear}-${pad(viewMonth + 1)}-${pad(day)}`;
    if (minDate && dateStr < minDate) return;
    if (maxDate && dateStr > maxDate) return;
    onChange(dateStr);
    setVisible(false);
  };

  const isSelected = (day: number) => {
    return value === `${viewYear}-${pad(viewMonth + 1)}-${pad(day)}`;
  };

  const isDisabled = (day: number) => {
    const dateStr = `${viewYear}-${pad(viewMonth + 1)}-${pad(day)}`;
    if (minDate && dateStr < minDate) return true;
    if (maxDate && dateStr > maxDate) return true;
    return false;
  };

  const isToday = (day: number) => {
    const now = new Date();
    return viewYear === now.getFullYear() && viewMonth === now.getMonth() && day === now.getDate();
  };

  const displayValue = value
    ? new Date(value + "T12:00:00").toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" })
    : "";

  return (
    <>
      <TouchableOpacity
        style={[styles.trigger, { backgroundColor: colors.searchBg, borderColor: colors.searchBorder }]}
        onPress={() => {
          if (value) {
            const d = new Date(value + "T12:00:00");
            setViewYear(d.getFullYear());
            setViewMonth(d.getMonth());
          } else {
            const now = new Date();
            setViewYear(now.getFullYear());
            setViewMonth(now.getMonth());
          }
          setVisible(true);
        }}
        activeOpacity={0.7}
      >
        <Text style={[styles.triggerText, { color: displayValue ? colors.text : colors.textTertiary }]}>
          {displayValue || placeholder || "Seleccionar fecha"}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={colors.textTertiary} />
      </TouchableOpacity>

      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setVisible(false)}>
          <TouchableOpacity activeOpacity={1} onPress={() => {}}>
            <View style={[styles.calendarContainer, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <View style={styles.navRow}>
                <TouchableOpacity onPress={handlePrev} style={styles.navBtn}>
                  <Ionicons name="chevron-back" size={22} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.monthLabel, { color: colors.text }]}>
                  {MONTHS_ES[viewMonth]} {viewYear}
                </Text>
                <TouchableOpacity onPress={handleNext} style={styles.navBtn}>
                  <Ionicons name="chevron-forward" size={22} color={colors.text} />
                </TouchableOpacity>
              </View>

              <View style={styles.weekRow}>
                {DAYS_ES.map(d => (
                  <Text key={d} style={[styles.weekDay, { color: colors.textTertiary }]}>{d}</Text>
                ))}
              </View>

              <View style={styles.daysGrid}>
                {days.map((day, i) => (
                  <TouchableOpacity
                    key={i}
                    style={[
                      styles.dayCell,
                      day && isSelected(day) && styles.daySelected,
                      day && isToday(day) && !isSelected(day) && styles.dayToday,
                    ]}
                    onPress={() => day && !isDisabled(day) && handleSelect(day)}
                    disabled={!day || isDisabled(day)}
                  >
                    {day ? (
                      <Text style={[
                        styles.dayText,
                        { color: isSelected(day) ? "#FFF" : isDisabled(day) ? colors.textTertiary : colors.text },
                        isToday(day) && !isSelected(day) && { color: Colors.emerald },
                      ]}>
                        {day}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={styles.todayBtn} onPress={() => {
                const now = new Date();
                handleSelect(now.getDate());
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
              }}>
                <Text style={styles.todayBtnText}>Hoy</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  triggerText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  calendarContainer: {
    width: 320,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  navBtn: { padding: 4 },
  monthLabel: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  weekRow: { flexDirection: "row", marginBottom: 8 },
  weekDay: {
    width: 40,
    textAlign: "center",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  daysGrid: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: {
    width: 40,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
  },
  dayText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  daySelected: { backgroundColor: Colors.emerald },
  dayToday: { borderWidth: 1, borderColor: Colors.emerald },
  todayBtn: {
    alignSelf: "center",
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
  },
  todayBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: Colors.emerald },
});
