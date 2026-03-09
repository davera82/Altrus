import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  useColorScheme,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { getApiUrl } from "@/lib/query-client";

const Colors = {
  navy: "#0A1628",
  petrol: "#1B3A4B",
  card: "#111B2E",
  cardBorder: "#1E2D45",
  text: "#FFFFFF",
  textSecondary: "#94A3B8",
  negative: "#EF4444",
  positive: "#22C55E",
};

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme !== "light";

  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const webTop = Platform.OS === "web" ? 67 : 0;

  const handleSubmit = async () => {
    if (!email.trim()) {
      setError("Ingrese su email");
      return;
    }
    setError("");
    setLoading(true);
    try {
      let url: string;
      if (Platform.OS === "web") {
        url = "/api/auth/forgot-password";
      } else {
        const baseUrl = getApiUrl();
        url = `${baseUrl}api/auth/forgot-password`;
      }
      const res = await globalThis.fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Error al procesar solicitud");
      }
      setSent(true);
    } catch (e: any) {
      console.error("[ForgotPassword] Error:", e.message, e);
      setError(e.message || "Error al enviar solicitud");
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <View style={[styles.container, { backgroundColor: isDark ? Colors.navy : "#F8FAFC", paddingTop: insets.top + webTop }]}>
        <View style={styles.content}>
          <View style={styles.iconCircle}>
            <Ionicons name="mail-outline" size={40} color={Colors.petrol} />
          </View>
          <Text style={[styles.title, { color: isDark ? Colors.text : "#1E293B" }]}>
            Revisa tu correo
          </Text>
          <Text style={[styles.subtitle, { color: isDark ? Colors.textSecondary : "#64748B" }]}>
            Si existe una cuenta con {email.trim()}, recibirás un enlace para restablecer tu contraseña.
          </Text>
          <Pressable
            onPress={() => router.replace("/auth/login")}
            style={({ pressed }) => [styles.btn, { opacity: pressed ? 0.8 : 1 }]}
          >
            <Text style={styles.btnText}>Volver al Inicio de Sesión</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: isDark ? Colors.navy : "#F8FAFC", paddingTop: insets.top + webTop }]}>
      <View style={styles.content}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={isDark ? Colors.text : "#1E293B"} />
        </Pressable>

        <Text style={[styles.title, { color: isDark ? Colors.text : "#1E293B" }]}>
          Recuperar Contraseña
        </Text>
        <Text style={[styles.subtitle, { color: isDark ? Colors.textSecondary : "#64748B" }]}>
          Ingresa tu email y te enviaremos un enlace para restablecer tu contraseña
        </Text>

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={16} color={Colors.negative} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: isDark ? Colors.textSecondary : "#64748B" }]}>Email</Text>
          <TextInput
            style={[styles.input, {
              backgroundColor: isDark ? Colors.card : "#FFFFFF",
              borderColor: isDark ? Colors.cardBorder : "#E2E8F0",
              color: isDark ? Colors.text : "#1E293B",
            }]}
            placeholder="tu@email.com"
            placeholderTextColor={isDark ? "#475569" : "#94A3B8"}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            testID="forgot-email"
          />
        </View>

        <Pressable
          onPress={handleSubmit}
          disabled={loading}
          style={({ pressed }) => [styles.btn, { opacity: pressed || loading ? 0.8 : 1 }]}
          testID="forgot-submit"
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.btnText}>Enviar Enlace</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() => router.replace("/auth/login")}
          style={styles.linkBtn}
        >
          <Text style={[styles.linkText, { color: isDark ? Colors.textSecondary : "#64748B" }]}>
            Volver al{" "}
            <Text style={{ color: Colors.petrol, fontFamily: "Inter_600SemiBold" }}>Inicio de Sesión</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center" },
  content: { paddingHorizontal: 32 },
  backBtn: { marginBottom: 24 },
  iconCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: "rgba(27,58,75,0.1)", justifyContent: "center", alignItems: "center", alignSelf: "center", marginBottom: 24 },
  title: { fontSize: 28, fontFamily: "Inter_700Bold", textAlign: "center", marginBottom: 8 },
  subtitle: { fontSize: 15, fontFamily: "Inter_400Regular", textAlign: "center", marginBottom: 32, lineHeight: 22 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(239,68,68,0.1)", padding: 12, borderRadius: 10, marginBottom: 16 },
  errorText: { color: Colors.negative, fontSize: 13, fontFamily: "Inter_500Medium", flex: 1 },
  inputGroup: { marginBottom: 16 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium", marginBottom: 6, marginLeft: 4 },
  input: { height: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, fontSize: 15, fontFamily: "Inter_400Regular" },
  btn: { backgroundColor: Colors.petrol, height: 50, borderRadius: 12, justifyContent: "center", alignItems: "center", marginTop: 8 },
  btnText: { color: "#FFFFFF", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  linkBtn: { marginTop: 24, alignItems: "center" },
  linkText: { fontSize: 14, fontFamily: "Inter_400Regular" },
});
