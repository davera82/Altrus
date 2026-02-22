import React from "react";
import { StyleSheet, Text, View, useColorScheme } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";

interface DisclaimerBannerProps {
  compact?: boolean;
}

export default function DisclaimerBanner({ compact = false }: DisclaimerBannerProps) {
  const isDark = useColorScheme() === "dark";
  const colors = isDark ? Colors.dark : Colors.light;

  if (compact) {
    return (
      <View style={[styles.compactContainer, { backgroundColor: isDark ? "rgba(148,163,184,0.06)" : "rgba(148,163,184,0.08)" }]}>
        <Ionicons name="alert-circle-outline" size={13} color={colors.textTertiary} />
        <Text style={[styles.compactText, { color: colors.textTertiary }]}>
          Rentabilidades pasadas no garantizan rentabilidades futuras. Informacion referencial, no constituye asesoria financiera.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: isDark ? "rgba(148,163,184,0.06)" : "rgba(148,163,184,0.08)" }]}>
      <View style={styles.row}>
        <Ionicons name="shield-checkmark-outline" size={15} color={colors.textTertiary} />
        <Text style={[styles.title, { color: colors.textSecondary }]}>Aviso Legal</Text>
      </View>
      <Text style={[styles.text, { color: colors.textTertiary }]}>
        La informacion contenida en esta aplicacion es de caracter referencial e informativo, y no constituye una oferta, recomendacion o asesoria de inversion en los terminos de la Ley N° 18.045 de Mercado de Valores ni de la Norma de Caracter General N° 311 de la CMF.
      </Text>
      <Text style={[styles.text, { color: colors.textTertiary }]}>
        Rentabilidades pasadas no garantizan rentabilidades futuras. Los fondos mutuos no son depositos ni garantias del Estado, y su valor puede subir o bajar segun condiciones de mercado.
      </Text>
      <Text style={[styles.text, { color: colors.textTertiary }]}>
        Antes de invertir, consulte el Reglamento Interno del fondo, su folleto informativo disponible en cmfchile.cl, y considere su perfil de riesgo. Se recomienda consultar con un asesor financiero debidamente inscrito en el Registro de la CMF.
      </Text>
      <Text style={[styles.sources, { color: colors.textTertiary }]}>
        Fuentes: AAFM (Asociacion de Administradoras de Fondos Mutuos de Chile), CMF (Comision para el Mercado Financiero), mindicador.cl (Banco Central de Chile).
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
    padding: 14,
    borderRadius: 12,
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  title: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  text: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    lineHeight: 16,
  },
  sources: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    lineHeight: 15,
    fontStyle: "italic",
    marginTop: 2,
  },
  compactContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    padding: 10,
    borderRadius: 10,
  },
  compactText: {
    flex: 1,
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    lineHeight: 14,
  },
});
