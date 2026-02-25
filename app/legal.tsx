import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Platform,
  useColorScheme,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import Animated, { FadeIn } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { apiRequest } from "@/lib/query-client";

interface LegalSection {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  paragraphs: string[];
}

const sections: LegalSection[] = [
  {
    id: "privacy",
    icon: "lock-closed-outline",
    title: "Politica de Privacidad",
    paragraphs: [
      "Clarity Fondos Chile respeta su privacidad. Esta aplicacion no requiere registro, autenticacion ni creacion de cuentas de usuario.",
      "Datos almacenados: La unica informacion que se almacena son las carteras de inversion que usted crea voluntariamente dentro de la aplicacion (nombres de cartera, fondos seleccionados, montos y fechas de transacciones). Estos datos se guardan en un servidor seguro y no estan vinculados a ningun dato personal identificable.",
      "Datos NO recopilados: No recopilamos nombre, correo electronico, telefono, ubicacion, identificadores del dispositivo ni ningun otro dato personal. No utilizamos cookies de seguimiento, analytics de terceros ni herramientas de perfilamiento.",
      "Comparticion de datos: No compartimos, vendemos ni transferimos datos a terceros. Los datos financieros mostrados (rentabilidades, TAC, composicion de cartera) provienen de fuentes publicas oficiales y no contienen informacion personal.",
      "Seguridad: Los datos se transmiten mediante conexiones cifradas (HTTPS/TLS). El almacenamiento en servidor utiliza bases de datos con acceso restringido.",
      "Ley N° 19.628 sobre Proteccion de la Vida Privada: Al no recopilar datos personales, esta aplicacion cumple con el marco regulatorio chileno de proteccion de datos. Usted puede eliminar todos los datos almacenados en cualquier momento desde esta pantalla.",
      "Cambios a esta politica: Cualquier modificacion sera reflejada en esta seccion con la fecha de actualizacion correspondiente.",
      "Ultima actualizacion: 25 de febrero de 2026.",
    ],
  },
  {
    id: "terms",
    icon: "document-text-outline",
    title: "Terminos de Uso",
    paragraphs: [
      "Clarity Fondos Chile es una herramienta informativa y educativa. Al utilizar esta aplicacion, usted acepta los siguientes terminos:",
      "1. Proposito informativo: La informacion presentada es de caracter referencial. No constituye una oferta, solicitud, recomendacion ni asesoria de inversion en los terminos de la Ley N° 18.045 de Mercado de Valores ni de la Ley N° 20.712 de Fondos Mutuos.",
      "2. No somos entidad regulada: Clarity Fondos Chile no es una administradora de fondos mutuos, corredora de bolsa, agente de valores ni entidad regulada por la Comision para el Mercado Financiero (CMF).",
      "3. Riesgo de inversion: Las rentabilidades pasadas no garantizan rentabilidades futuras. Los fondos mutuos no son depositos, no cuentan con garantia estatal, y su valor puede subir o bajar segun condiciones de mercado.",
      "4. Responsabilidad del usuario: Las decisiones de inversion son responsabilidad exclusiva del usuario. Se recomienda consultar con un asesor financiero debidamente inscrito en el Registro de Asesores de la CMF antes de invertir.",
      "5. Precision de datos: Si bien nos esforzamos por presentar informacion precisa y actualizada, no garantizamos la exactitud, completitud ni oportunidad de los datos. Para informacion oficial, consulte directamente las fuentes primarias.",
      "6. Disponibilidad: No garantizamos la disponibilidad ininterrumpida del servicio. La aplicacion puede estar sujeta a mantenimiento o interrupciones.",
    ],
  },
  {
    id: "sources",
    icon: "server-outline",
    title: "Fuentes de Datos",
    paragraphs: [
      "AAFM (Asociacion de Administradoras de Fondos Mutuos de Chile): Datos de rentabilidad nominal (MTD, 3M, 6M, YTD, 1Y, 3Y, 5Y), TAC (Tasa Anual de Costos), SRRI (Indicador Sintetico de Riesgo y Rentabilidad) y volatilidad. Fuente: api.dashboardffmm.abaqus.cl.",
      "CMF (Comision para el Mercado Financiero): Composicion de cartera de inversiones (reportes FECU), Reglamento Interno de cada fondo, y datos complementarios de valor cuota historico. Fuente: cmfchile.cl.",
      "Banco Central de Chile (BCCh) via mindicador.cl: Indicadores macroeconomicos incluyendo Dolar Observado, UF (Unidad de Fomento), UTM, IPC (Indice de Precios al Consumidor) y TPM (Tasa de Politica Monetaria).",
      "Los datos se actualizan periodicamente segun la disponibilidad de cada fuente. Pueden existir retrasos respecto a la informacion oficial publicada. Para datos en tiempo real, consulte directamente los sitios oficiales.",
    ],
  },
  {
    id: "legal",
    icon: "shield-checkmark-outline",
    title: "Aviso Legal",
    paragraphs: [
      "La informacion contenida en esta aplicacion es de caracter referencial e informativo, conforme a lo dispuesto en la Norma de Caracter General N° 311 de la CMF sobre publicidad y difusion de informacion de fondos mutuos.",
      "Las rentabilidades mostradas son nominales y no consideran comisiones de entrada o salida que pueda cobrar cada fondo. Los retornos calculados en la seccion de carteras utilizan la metodologia TWR (Time-Weighted Return) basada en valor cuota.",
      "Los indicadores de riesgo (SRRI, volatilidad, RAR) son calculados a partir de datos historicos y no constituyen predicciones de comportamiento futuro.",
      "El efecto cambiario (FX Effect) en carteras con fondos denominados en USD se calcula ponderando la variacion del Dolar Observado por la exposicion en dolares de la cartera.",
      "Antes de invertir, consulte el Reglamento Interno del fondo, su folleto informativo disponible en cmfchile.cl, y considere su perfil de riesgo personal.",
      "Normativa aplicable: Ley N° 18.045, Ley N° 20.712, DL N° 3.538, NCG N° 311 CMF, Ley N° 19.628.",
    ],
  },
];

function SectionCard({
  section,
  isDark,
}: {
  section: LegalSection;
  isDark: boolean;
}) {
  const colors = isDark ? Colors.dark : Colors.light;
  const [expanded, setExpanded] = useState(section.id === "privacy");

  return (
    <Pressable
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.cardBorder,
        },
      ]}
      onPress={() => {
        Haptics.selectionAsync();
        setExpanded(!expanded);
      }}
    >
      <View style={styles.cardHeader}>
        <View
          style={[
            styles.iconWrap,
            {
              backgroundColor: isDark
                ? "rgba(16,185,129,0.12)"
                : "rgba(16,185,129,0.08)",
            },
          ]}
        >
          <Ionicons name={section.icon} size={22} color={Colors.emerald} />
        </View>
        <Text
          style={[
            styles.cardTitle,
            { color: colors.text, fontFamily: "Inter_600SemiBold" },
          ]}
          numberOfLines={1}
        >
          {section.title}
        </Text>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={20}
          color={colors.textTertiary}
        />
      </View>

      {expanded && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.cardBody}>
          {section.paragraphs.map((p, i) => (
            <Text
              key={i}
              style={[
                styles.paragraph,
                { color: colors.text, fontFamily: "Inter_400Regular" },
              ]}
            >
              {p}
            </Text>
          ))}
        </Animated.View>
      )}
    </Pressable>
  );
}

export default function LegalScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isWeb = Platform.OS === "web";
  const [deleting, setDeleting] = useState(false);

  const handleDeleteAllData = () => {
    Alert.alert(
      "Eliminar Todos los Datos",
      "Esta accion eliminara todas sus carteras, posiciones y transacciones de forma permanente. Esta accion no se puede deshacer.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar Todo",
          style: "destructive",
          onPress: async () => {
            try {
              setDeleting(true);
              await apiRequest("DELETE", "/api/portfolios/all");
              queryClient.invalidateQueries({ queryKey: ["/api/portfolios"] });
              Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success,
              );
              Alert.alert(
                "Datos Eliminados",
                "Todos sus datos han sido eliminados exitosamente.",
              );
            } catch (err: any) {
              Alert.alert(
                "Error",
                "No se pudieron eliminar los datos. Intente nuevamente.",
              );
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={
          isDark
            ? [Colors.navy, Colors.deepBlue]
            : [Colors.deepBlue, "#0D1F3C"]
        }
        style={[
          styles.header,
          { paddingTop: insets.top + (isWeb ? 67 : 0) + 12 },
        ]}
      >
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            style={styles.backBtn}
          >
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text
              style={[styles.headerTitle, { fontFamily: "Inter_700Bold" }]}
            >
              Legal y Privacidad
            </Text>
            <Text
              style={[
                styles.headerSub,
                { fontFamily: "Inter_400Regular" },
              ]}
            >
              Politica de privacidad, terminos y fuentes
            </Text>
          </View>
          <View style={styles.headerIcon}>
            <Ionicons
              name="shield-checkmark"
              size={24}
              color={Colors.emeraldLight}
            />
          </View>
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 40 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {sections.map((s) => (
          <SectionCard key={s.id} section={s} isDark={isDark} />
        ))}

        <View style={styles.deleteSection}>
          <View
            style={[
              styles.deleteBanner,
              {
                backgroundColor: isDark
                  ? "rgba(239,68,68,0.08)"
                  : "rgba(239,68,68,0.05)",
                borderColor: isDark
                  ? "rgba(239,68,68,0.2)"
                  : "rgba(239,68,68,0.15)",
              },
            ]}
          >
            <View style={styles.deleteHeader}>
              <Ionicons
                name="trash-outline"
                size={20}
                color={isDark ? "#F87171" : "#EF4444"}
              />
              <Text
                style={[
                  styles.deleteTitle,
                  {
                    color: isDark ? "#F87171" : "#EF4444",
                    fontFamily: "Inter_600SemiBold",
                  },
                ]}
              >
                Eliminar Todos los Datos
              </Text>
            </View>
            <Text
              style={[
                styles.deleteDesc,
                {
                  color: colors.textSecondary,
                  fontFamily: "Inter_400Regular",
                },
              ]}
            >
              Elimina todas las carteras, posiciones y transacciones almacenadas.
              Esta accion es irreversible.
            </Text>
            <Pressable
              style={[
                styles.deleteBtn,
                {
                  backgroundColor: isDark ? "#DC2626" : "#EF4444",
                  opacity: deleting ? 0.6 : 1,
                },
              ]}
              onPress={handleDeleteAllData}
              disabled={deleting}
            >
              {deleting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="trash" size={16} color="#FFFFFF" />
                  <Text
                    style={[
                      styles.deleteBtnText,
                      { fontFamily: "Inter_600SemiBold" },
                    ]}
                  >
                    Eliminar Todo
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        </View>

        <View style={styles.footer}>
          <Text
            style={[
              styles.footerText,
              { color: colors.textTertiary, fontFamily: "Inter_400Regular" },
            ]}
          >
            Clarity Fondos Chile v1.0
          </Text>
          <Text
            style={[
              styles.footerText,
              { color: colors.textTertiary, fontFamily: "Inter_400Regular" },
            ]}
          >
            Herramienta informativa — No constituye asesoria financiera
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 16 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 22, color: "#FFFFFF", letterSpacing: -0.3 },
  headerSub: { fontSize: 13, color: "#94A3B8", marginTop: 2 },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(16,185,129,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: { paddingTop: 16 },
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { flex: 1, fontSize: 15 },
  cardBody: { marginTop: 16, gap: 10 },
  paragraph: { fontSize: 13, lineHeight: 20 },
  deleteSection: { marginTop: 16 },
  deleteBanner: {
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  deleteHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  deleteTitle: { fontSize: 15 },
  deleteDesc: { fontSize: 13, lineHeight: 19 },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
  },
  deleteBtnText: { fontSize: 14, color: "#FFFFFF" },
  footer: {
    alignItems: "center",
    marginTop: 32,
    gap: 4,
  },
  footerText: { fontSize: 12 },
});
