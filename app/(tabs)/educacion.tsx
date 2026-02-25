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
import { Ionicons, Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import Colors from "@/constants/colors";

interface EducationTopic {
  id: string;
  icon: string;
  iconSet: "ionicons" | "feather" | "material";
  title: string;
  shortDesc: string;
  content: string[];
  tip: string;
}

const topics: EducationTopic[] = [
  {
    id: "tac",
    icon: "receipt-outline",
    iconSet: "ionicons",
    title: "Que es el TAC?",
    shortDesc: "Total Annual Cost - El costo real de tu fondo",
    content: [
      "El TAC (Total Annual Cost o Costo Total Anual) es el porcentaje que pagas cada ano por tener tu dinero en un fondo mutuo. Incluye la remuneracion de la administradora, gastos operacionales y otros costos.",
      "Por ejemplo, si inviertes $10.000.000 en un fondo con TAC de 1.5%, pagaras aproximadamente $150.000 al ano en comisiones, aunque no lo veas directamente porque se descuenta del valor cuota.",
      "Un TAC mas bajo significa que te quedas con una mayor porcion de las ganancias. La diferencia entre un TAC de 0.5% y uno de 1.5% puede significar millones de pesos en el largo plazo.",
    ],
    tip: "Busca fondos con TAC bajo, especialmente en renta fija donde las rentabilidades son menores.",
  },
  {
    id: "volatilidad",
    icon: "activity",
    iconSet: "feather",
    title: "Que es la Volatilidad?",
    shortDesc: "Cuanto sube y baja tu inversion",
    content: [
      "La volatilidad mide cuanto varia el precio de un fondo en el tiempo. Una volatilidad alta significa que el valor puede subir mucho, pero tambien bajar mucho. Una volatilidad baja indica movimientos mas suaves.",
      "Se mide como la desviacion estandar anualizada de los retornos. Un fondo con 15% de volatilidad puede variar entre +15% y -15% en un ano tipico.",
      "La volatilidad no es lo mismo que el riesgo de perder dinero. Un fondo puede ser volatil pero rentable en el largo plazo, como los fondos accionarios.",
    ],
    tip: "Si tu horizonte de inversion es largo (+5 anos), puedes tolerar mas volatilidad a cambio de mayor rentabilidad esperada.",
  },
  {
    id: "rentabilidad",
    icon: "trending-up",
    iconSet: "feather",
    title: "Rentabilidad: Que mirar?",
    shortDesc: "Como leer los numeros de rendimiento",
    content: [
      "La rentabilidad te dice cuanto ha ganado (o perdido) un fondo en un periodo. Se muestra como porcentaje: +5% significa que $1.000.000 se convirtieron en $1.050.000.",
      "Rentabilidad a 30 dias: Muestra el corto plazo, puede ser volatil. Rentabilidad a 1 ano: Da una vision mas estable. Rentabilidad historica: La mas confiable para decisiones.",
      "Recuerda: Rentabilidad pasada NO garantiza rentabilidad futura. Un fondo que gano 20% el ano pasado puede perder 10% este ano.",
    ],
    tip: "Compara la rentabilidad descontando el TAC para ver cuanto realmente ganas.",
  },
  {
    id: "tipos",
    icon: "pie-chart-outline",
    iconSet: "ionicons",
    title: "Tipos de Fondos",
    shortDesc: "Accionario, Deuda y Balanceado",
    content: [
      "Accionario: Invierte en acciones de empresas. Mayor riesgo pero mayor rentabilidad potencial. Ideal para plazos largos (+5 anos).",
      "Deuda (Renta Fija): Invierte en bonos, depositos y pagares. Menor riesgo y rentabilidad mas predecible. Ideal para plazos cortos o perfil conservador.",
      "Balanceado: Mezcla acciones y renta fija. Busca equilibrio entre riesgo y retorno. Ideal para plazos medianos (2-5 anos).",
    ],
    tip: "Tu eleccion depende de tu horizonte de tiempo y tolerancia al riesgo. Diversificar entre tipos es una buena estrategia.",
  },
  {
    id: "agf",
    icon: "chart-timeline-variant-shimmer",
    iconSet: "material",
    title: "Que es una AGF?",
    shortDesc: "Administradoras Generales de Fondos",
    content: [
      "Una AGF (Administradora General de Fondos) es la empresa que administra tu fondo mutuo. Son fiscalizadas por la CMF (Comision para el Mercado Financiero).",
      "En Chile hay varias AGFs conocidas como Fintual, Banchile, BTG Pactual, BICE, Santander, Scotia, entre otras. Cada una ofrece distintos fondos con diferentes estrategias.",
      "Puedes tener fondos en multiples AGFs. Compara no solo entre fondos de la misma AGF sino entre todas para encontrar la mejor opcion.",
    ],
    tip: "Todas las AGFs en Chile estan reguladas. La diferencia esta en sus comisiones, estrategias y servicio.",
  },
];

const legalTopics: EducationTopic[] = [
  {
    id: "disclaimer",
    icon: "shield-checkmark-outline",
    iconSet: "ionicons",
    title: "Aviso Legal y Disclaimer",
    shortDesc: "Condiciones de uso de la informacion",
    content: [
      "La informacion contenida en esta aplicacion es de caracter referencial e informativo. No constituye una oferta, solicitud, recomendacion o asesoria de inversion en los terminos de la Ley N° 18.045 de Mercado de Valores, la Ley N° 20.712 de Fondos Mutuos, ni de la Norma de Caracter General N° 311 de la CMF.",
      "Las rentabilidades pasadas no garantizan rentabilidades futuras. Los fondos mutuos no son depositos, no cuentan con garantia estatal, y su valor puede subir o bajar segun las condiciones de mercado.",
      "Clarity Fondos Chile no es una administradora de fondos, corredora de bolsa, ni entidad regulada por la Comision para el Mercado Financiero (CMF). Esta aplicacion solo recopila y presenta informacion publica disponible.",
      "Antes de tomar cualquier decision de inversion, se recomienda consultar con un asesor financiero debidamente inscrito en el Registro de Asesores de Inversion de la CMF, y revisar el Reglamento Interno y el folleto informativo del fondo disponibles en cmfchile.cl.",
    ],
    tip: "Nunca inviertas dinero que necesitas a corto plazo sin consultar con un profesional financiero.",
  },
  {
    id: "fuentes",
    icon: "server-outline",
    iconSet: "ionicons",
    title: "Fuentes de Datos",
    shortDesc: "De donde viene la informacion",
    content: [
      "Fondos mutuos: AAFM (Asociacion de Administradoras de Fondos Mutuos de Chile), entidad gremial que agrupa a las AGFs. Los datos de rentabilidad, TAC, SRRI y volatilidad provienen de su plataforma Dashboard FFMM.",
      "Composicion de cartera: Comision para el Mercado Financiero (CMF), obtenida de los reportes FECU de cartera de inversiones publicados por cada fondo.",
      "Indicadores economicos: mindicador.cl, servicio basado en datos del Banco Central de Chile (UF, UTM, Dolar Observado, IPC, TPM).",
      "Mercados internacionales: Datos referenciales con delay. No deben utilizarse para tomar decisiones de trading en tiempo real.",
      "Los datos se actualizan periodicamente pero pueden tener retrasos respecto a la informacion oficial. Para datos actualizados en tiempo real, consulte directamente los sitios oficiales de cada fuente.",
    ],
    tip: "Siempre verifica la informacion con fuentes oficiales antes de tomar decisiones de inversion.",
  },
  {
    id: "normativa",
    icon: "document-text-outline",
    iconSet: "ionicons",
    title: "Normativa Aplicable",
    shortDesc: "Marco regulatorio chileno",
    content: [
      "Ley N° 18.045 - Ley de Mercado de Valores: Regula la oferta publica de valores y las actividades de intermediacion en Chile.",
      "Ley N° 20.712 - Ley Unica de Fondos: Establece el marco legal para fondos mutuos y fondos de inversion en Chile, incluyendo requisitos de informacion al publico.",
      "NCG N° 311 de la CMF: Regula la publicidad y difusion de informacion sobre fondos mutuos, estableciendo que toda informacion debe ser veraz, suficiente y oportuna.",
      "Ley N° 19.628 - Proteccion de Datos Personales: Esta aplicacion no recopila ni almacena datos personales de los usuarios. No requiere registro ni autenticacion.",
      "DL N° 3.538 - Comision para el Mercado Financiero: La CMF es el organismo fiscalizador encargado de supervisar a las AGFs y proteger a los inversionistas.",
    ],
    tip: "Puedes consultar toda la normativa vigente en www.cmfchile.cl y www.bcn.cl/leychile.",
  },
  {
    id: "riesgos",
    icon: "warning-outline",
    iconSet: "ionicons",
    title: "Advertencia de Riesgos",
    shortDesc: "Riesgos asociados a fondos mutuos",
    content: [
      "Riesgo de mercado: El valor de las inversiones puede fluctuar por cambios en tasas de interes, tipo de cambio, precios de acciones y condiciones economicas generales.",
      "Riesgo de liquidez: Algunos fondos pueden tener plazos de rescate de hasta 10 dias habiles. Verifique las condiciones de rescate antes de invertir.",
      "Riesgo de credito: En fondos de renta fija, existe el riesgo de que los emisores de los instrumentos no cumplan con sus obligaciones de pago.",
      "Riesgo de concentracion: Fondos con alta concentracion en un sector, region o tipo de activo pueden tener mayor volatilidad.",
      "Informe de riesgos: Cada fondo cuenta con un indicador SRRI (Indicador Sintetico de Riesgo y Rentabilidad) en escala de 1 a 7. A mayor SRRI, mayor riesgo y mayor rentabilidad potencial esperada.",
    ],
    tip: "Diversifica tus inversiones entre distintos tipos de fondos y administradoras para reducir riesgos.",
  },
];

function TopicCard({ topic, isDark }: { topic: EducationTopic; isDark: boolean }) {
  const colors = isDark ? Colors.dark : Colors.light;
  const [expanded, setExpanded] = useState(false);

  const getIcon = () => {
    switch (topic.iconSet) {
      case "ionicons":
        return <Ionicons name={topic.icon as any} size={22} color={Colors.emerald} />;
      case "feather":
        return <Feather name={topic.icon as any} size={22} color={Colors.emerald} />;
      case "material":
        return <MaterialCommunityIcons name={topic.icon as any} size={22} color={Colors.emerald} />;
    }
  };

  return (
    <Pressable
      onPress={() => {
        if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setExpanded(!expanded);
      }}
      style={[
        styles.topicCard,
        {
          backgroundColor: colors.card,
          borderColor: expanded ? Colors.emerald : colors.cardBorder,
        },
      ]}
    >
      <View style={styles.topicHeader}>
        <View style={[styles.topicIconContainer, { backgroundColor: isDark ? "rgba(16, 185, 129, 0.12)" : "rgba(16, 185, 129, 0.08)" }]}>
          {getIcon()}
        </View>
        <View style={styles.topicInfo}>
          <Text style={[styles.topicTitle, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
            {topic.title}
          </Text>
          <Text style={[styles.topicDesc, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
            {topic.shortDesc}
          </Text>
        </View>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={20}
          color={colors.textTertiary}
        />
      </View>

      {expanded && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.topicContent}>
          {topic.content.map((paragraph, i) => (
            <Text
              key={i}
              style={[styles.topicParagraph, { color: colors.text, fontFamily: "Inter_400Regular" }]}
            >
              {paragraph}
            </Text>
          ))}
          <View style={[styles.tipBox, { backgroundColor: isDark ? "rgba(16, 185, 129, 0.08)" : "#ECFDF5" }]}>
            <Ionicons name="bulb-outline" size={18} color={Colors.emerald} />
            <Text style={[styles.tipText, { color: isDark ? Colors.emeraldLight : Colors.emeraldDark, fontFamily: "Inter_500Medium" }]}>
              {topic.tip}
            </Text>
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}

export default function EducacionScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const webTopPadding = Platform.OS === "web" ? 67 : 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={isDark ? [Colors.navy, Colors.deepBlue] : [Colors.deepBlue, "#0D1F3C"]}
        style={[styles.header, { paddingTop: insets.top + webTopPadding + 16 }]}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.headerTitle, { fontFamily: "Inter_700Bold" }]}>Aprende</Text>
            <Text style={[styles.headerSubtitle, { fontFamily: "Inter_400Regular" }]}>
              Educacion Financiera
            </Text>
          </View>
          <View style={styles.headerIcon}>
            <Ionicons name="school" size={26} color={Colors.emeraldLight} />
          </View>
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Platform.OS === "web" ? 34 + 84 : insets.bottom + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.introBanner, { backgroundColor: isDark ? Colors.navyLight : "#F0FDF4" }]}>
          <Ionicons name="information-circle" size={20} color={Colors.emerald} />
          <Text style={[styles.introText, { color: isDark ? Colors.emeraldLight : Colors.emeraldDark, fontFamily: "Inter_500Medium" }]}>
            Entender estos conceptos te ayudara a tomar mejores decisiones con tus inversiones.
          </Text>
        </View>

        {topics.map((topic) => (
          <TopicCard key={topic.id} topic={topic} isDark={isDark} />
        ))}

        <View style={styles.legalSectionHeader}>
          <View style={[styles.legalIconWrap, { backgroundColor: isDark ? "rgba(148,163,184,0.1)" : "rgba(148,163,184,0.08)" }]}>
            <Ionicons name="shield-checkmark" size={20} color={colors.textSecondary} />
          </View>
          <View>
            <Text style={[styles.legalTitle, { color: colors.text, fontFamily: "Inter_700Bold" }]}>
              Legal y Normativa
            </Text>
            <Text style={[styles.legalSubtitle, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
              Disclaimer, fuentes y regulacion chilena
            </Text>
          </View>
        </View>

        {legalTopics.map((topic) => (
          <TopicCard key={topic.id} topic={topic} isDark={isDark} />
        ))}

        <View style={[styles.disclaimerBox, { backgroundColor: colors.chipBg }]}>
          <Feather name="alert-circle" size={16} color={colors.textTertiary} />
          <Text style={[styles.disclaimerText, { color: colors.textTertiary, fontFamily: "Inter_400Regular" }]}>
            Este contenido es educativo y no constituye asesoria financiera. Consulta siempre con un asesor antes de invertir. Regulacion: CMF Chile (cmfchile.cl).
          </Text>
        </View>

        <Pressable
          style={[styles.legalLink, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
          onPress={() => {
            Haptics.selectionAsync();
            router.push("/legal");
          }}
        >
          <View style={[styles.legalLinkIcon, { backgroundColor: isDark ? "rgba(16,185,129,0.12)" : "rgba(16,185,129,0.08)" }]}>
            <Ionicons name="shield-checkmark" size={20} color={Colors.emerald} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.legalLinkTitle, { color: colors.text, fontFamily: "Inter_600SemiBold" }]}>
              Legal y Privacidad
            </Text>
            <Text style={[styles.legalLinkSub, { color: colors.textSecondary, fontFamily: "Inter_400Regular" }]}>
              Politica de privacidad, terminos y gestion de datos
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerTitle: { fontSize: 26, color: "#FFFFFF", letterSpacing: -0.5 },
  headerSubtitle: { fontSize: 14, color: "#94A3B8", marginTop: 4 },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: { paddingTop: 16 },
  introBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 14,
    borderRadius: 12,
  },
  introText: { flex: 1, fontSize: 13, lineHeight: 18 },
  topicCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  topicHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  topicIconContainer: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  topicInfo: { flex: 1 },
  topicTitle: { fontSize: 15 },
  topicDesc: { fontSize: 12, marginTop: 2 },
  topicContent: { marginTop: 16, gap: 12 },
  topicParagraph: { fontSize: 14, lineHeight: 22 },
  tipBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 10,
    marginTop: 4,
  },
  tipText: { flex: 1, fontSize: 13, lineHeight: 19 },
  legalSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 24,
    marginBottom: 16,
  },
  legalIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  legalTitle: { fontSize: 17 },
  legalSubtitle: { fontSize: 12, marginTop: 2 },
  disclaimerBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 14,
    borderRadius: 12,
  },
  disclaimerText: { flex: 1, fontSize: 12, lineHeight: 17 },
  legalLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  legalLinkIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  legalLinkTitle: { fontSize: 15 },
  legalLinkSub: { fontSize: 12, marginTop: 2 },
});
