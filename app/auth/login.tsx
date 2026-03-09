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
  Image,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/contexts/AuthContext";
import { Ionicons } from "@expo/vector-icons";

const Colors = {
  navy: "#0A1628",
  deepBlue: "#0D1F3C",
  petrol: "#1B3A4B",
  petrolDark: "#0F2530",
  card: "#111B2E",
  cardBorder: "#1E2D45",
  text: "#FFFFFF",
  textSecondary: "#94A3B8",
  negative: "#EF4444",
};

export default function LoginScreen() {
  const { login } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme !== "light";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const webTop = Platform.OS === "web" ? 67 : 0;

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError("Complete todos los campos");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (e: any) {
      setError(e.message || "Error al iniciar sesión");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? Colors.navy : "#F8FAFC", paddingTop: insets.top + webTop }]}>
      <View style={styles.content}>
        <Image
          source={require("@/assets/images/altrus-logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={[styles.title, { color: isDark ? Colors.text : "#1E293B" }]}>
          Iniciar Sesión
        </Text>
        <Text style={[styles.subtitle, { color: isDark ? Colors.textSecondary : "#64748B" }]}>
          Accede a tu cuenta de Altrus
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
            accessibilityLabel="Email"
            testID="login-email"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: isDark ? Colors.textSecondary : "#64748B" }]}>Contraseña</Text>
          <View style={styles.passwordWrap}>
            <TextInput
              style={[styles.input, styles.passwordInput, {
                backgroundColor: isDark ? Colors.card : "#FFFFFF",
                borderColor: isDark ? Colors.cardBorder : "#E2E8F0",
                color: isDark ? Colors.text : "#1E293B",
              }]}
              placeholder="••••••••"
              placeholderTextColor={isDark ? "#475569" : "#94A3B8"}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              accessibilityLabel="Contraseña"
              testID="login-password"
            />
            <Pressable
              onPress={() => setShowPassword(!showPassword)}
              style={styles.eyeBtn}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            >
              <Ionicons name={showPassword ? "eye-off" : "eye"} size={20} color={isDark ? Colors.textSecondary : "#64748B"} />
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={handleLogin}
          disabled={loading}
          style={({ pressed }) => [
            styles.btn,
            { opacity: pressed || loading ? 0.8 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Iniciar sesión"
          testID="login-submit"
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.btnText}>Iniciar Sesión</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() => router.push("/auth/forgot-password")}
          style={styles.forgotBtn}
          accessibilityRole="link"
          accessibilityLabel="Recuperar contraseña"
        >
          <Text style={[styles.forgotText, { color: Colors.petrol }]}>
            ¿Olvidó su contraseña?
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.replace("/auth/register")}
          style={styles.linkBtn}
          accessibilityRole="link"
          accessibilityLabel="Crear cuenta nueva"
        >
          <Text style={[styles.linkText, { color: isDark ? Colors.textSecondary : "#64748B" }]}>
            ¿No tienes cuenta?{" "}
            <Text style={{ color: Colors.petrol, fontFamily: "Inter_600SemiBold" }}>Crear cuenta</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center" },
  content: { paddingHorizontal: 32 },
  logo: { width: 368, height: 115, alignSelf: "flex-start", marginBottom: 24 },
  title: { fontSize: 28, fontFamily: "Inter_700Bold", textAlign: "center", marginBottom: 8 },
  subtitle: { fontSize: 15, fontFamily: "Inter_400Regular", textAlign: "center", marginBottom: 32 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(239,68,68,0.1)", padding: 12, borderRadius: 10, marginBottom: 16 },
  errorText: { color: Colors.negative, fontSize: 13, fontFamily: "Inter_500Medium", flex: 1 },
  inputGroup: { marginBottom: 16 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium", marginBottom: 6, marginLeft: 4 },
  input: { height: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, fontSize: 15, fontFamily: "Inter_400Regular" },
  passwordWrap: { position: "relative" },
  passwordInput: { paddingRight: 48 },
  eyeBtn: { position: "absolute", right: 12, top: 12 },
  btn: { backgroundColor: Colors.petrol, height: 50, borderRadius: 12, justifyContent: "center", alignItems: "center", marginTop: 8 },
  btnText: { color: "#FFFFFF", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  forgotBtn: { marginTop: 16, alignItems: "flex-end" },
  forgotText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  linkBtn: { marginTop: 24, alignItems: "center" },
  linkText: { fontSize: 14, fontFamily: "Inter_400Regular" },
});
