import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  useColorScheme,
  Platform,
  Modal,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/lib/query-client";

const Colors = {
  navy: "#0A1628",
  deepBlue: "#0D1F3C",
  petrol: "#1B3A4B",
  gold: "#F59E0B",
  card: "#111B2E",
  cardBorder: "#1E2D45",
  text: "#FFFFFF",
  textSecondary: "#94A3B8",
  negative: "#EF4444",
};

const TIER_CONFIG: Record<string, { label: string; color: string; icon: string }> = {
  basico: { label: "Básico", color: "#64748B", icon: "person-outline" },
  pro: { label: "Pro", color: Colors.petrol, icon: "star" },
  asesor: { label: "Asesor", color: Colors.gold, icon: "diamond" },
};

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme !== "light";
  const { user, logout } = useAuth();
  const webTop = Platform.OS === "web" ? 67 : 0;
  const webBottom = Platform.OS === "web" ? 34 : 0;

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const tier = user?.subscriptionTier || "basico";
  const tierConf = TIER_CONFIG[tier] || TIER_CONFIG.basico;

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await apiRequest("DELETE", "/api/auth/account");
      await logout();
    } catch (e: any) {
      console.warn("Delete error:", e);
    } finally {
      setDeleting(false);
      setShowDeleteModal(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? Colors.navy : "#F8FAFC" }]}>
      <View style={[styles.header, { paddingTop: insets.top + webTop + 16, backgroundColor: isDark ? Colors.navy : "#FFFFFF", borderBottomWidth: isDark ? 0 : 1, borderBottomColor: "#E5E5E5" }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <Ionicons name="chevron-back" size={24} color={isDark ? Colors.text : "#1E293B"} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: isDark ? Colors.text : "#1E293B" }]}>Mi Cuenta</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + webBottom + 24 }]}>
        <View style={[styles.profileCard, { backgroundColor: isDark ? Colors.card : "#FFFFFF", borderColor: isDark ? Colors.cardBorder : "#E2E8F0" }]}>
          <View style={[styles.avatar, { backgroundColor: tierConf.color + "20" }]}>
            <Ionicons name={tierConf.icon as any} size={32} color={tierConf.color} />
          </View>
          <Text style={[styles.email, { color: isDark ? Colors.text : "#1E293B" }]}>{user?.email}</Text>
          <View style={[styles.tierBadge, { backgroundColor: tierConf.color + "20" }]}>
            <Text style={[styles.tierText, { color: tierConf.color }]}>Plan {tierConf.label}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Pressable
            onPress={() => router.push("/subscription")}
            style={[styles.menuItem, { backgroundColor: isDark ? Colors.card : "#FFFFFF", borderColor: isDark ? Colors.cardBorder : "#E2E8F0" }]}
            accessibilityRole="button"
            accessibilityLabel="Gestionar suscripción"
          >
            <View style={[styles.menuIcon, { backgroundColor: Colors.petrol + "15" }]}>
              <Ionicons name="card" size={20} color={Colors.petrol} />
            </View>
            <Text style={[styles.menuText, { color: isDark ? Colors.text : "#1E293B" }]}>Gestionar Suscripción</Text>
            <Ionicons name="chevron-forward" size={18} color={isDark ? Colors.textSecondary : "#94A3B8"} />
          </Pressable>

          <Pressable
            onPress={() => router.push("/legal")}
            style={[styles.menuItem, { backgroundColor: isDark ? Colors.card : "#FFFFFF", borderColor: isDark ? Colors.cardBorder : "#E2E8F0" }]}
            accessibilityRole="button"
            accessibilityLabel="Legal y privacidad"
          >
            <View style={[styles.menuIcon, { backgroundColor: "#3B82F620" }]}>
              <Ionicons name="shield-checkmark" size={20} color="#3B82F6" />
            </View>
            <Text style={[styles.menuText, { color: isDark ? Colors.text : "#1E293B" }]}>Legal y Privacidad</Text>
            <Ionicons name="chevron-forward" size={18} color={isDark ? Colors.textSecondary : "#94A3B8"} />
          </Pressable>
        </View>

        <View style={styles.section}>
          <Pressable
            onPress={logout}
            style={[styles.menuItem, { backgroundColor: isDark ? Colors.card : "#FFFFFF", borderColor: isDark ? Colors.cardBorder : "#E2E8F0" }]}
            accessibilityRole="button"
            accessibilityLabel="Cerrar sesión"
          >
            <View style={[styles.menuIcon, { backgroundColor: "#F59E0B20" }]}>
              <Ionicons name="log-out" size={20} color="#F59E0B" />
            </View>
            <Text style={[styles.menuText, { color: isDark ? Colors.text : "#1E293B" }]}>Cerrar Sesión</Text>
          </Pressable>

          <Pressable
            onPress={() => setShowDeleteModal(true)}
            style={[styles.menuItem, { backgroundColor: isDark ? Colors.card : "#FFFFFF", borderColor: isDark ? Colors.cardBorder : "#E2E8F0" }]}
            accessibilityRole="button"
            accessibilityLabel="Eliminar cuenta"
          >
            <View style={[styles.menuIcon, { backgroundColor: Colors.negative + "15" }]}>
              <Ionicons name="trash" size={20} color={Colors.negative} />
            </View>
            <Text style={[styles.menuText, { color: Colors.negative }]}>Eliminar Cuenta</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal visible={showDeleteModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: isDark ? Colors.card : "#FFFFFF" }]}>
            <View style={[styles.modalIconWrap, { backgroundColor: Colors.negative + "15" }]}>
              <Ionicons name="warning" size={32} color={Colors.negative} />
            </View>
            <Text style={[styles.modalTitle, { color: isDark ? Colors.text : "#1E293B" }]}>
              ¿Eliminar cuenta?
            </Text>
            <Text style={[styles.modalDesc, { color: isDark ? Colors.textSecondary : "#64748B" }]}>
              Esta acción es irreversible. Se eliminarán todas sus carteras y datos asociados.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setShowDeleteModal(false)}
                style={[styles.modalBtn, { backgroundColor: isDark ? "#1E2D45" : "#E2E8F0" }]}
                accessibilityRole="button"
                accessibilityLabel="Cancelar"
              >
                <Text style={[styles.modalBtnText, { color: isDark ? Colors.textSecondary : "#475569" }]}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={handleDeleteAccount}
                disabled={deleting}
                style={[styles.modalBtn, { backgroundColor: Colors.negative }]}
                accessibilityRole="button"
                accessibilityLabel="Confirmar eliminación de cuenta"
              >
                {deleting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalBtnText, { color: "#FFFFFF" }]}>Eliminar</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 12 },
  backBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "center" },
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  content: { paddingHorizontal: 16, gap: 24, paddingTop: 8 },
  profileCard: { alignItems: "center", padding: 24, borderRadius: 16, borderWidth: 1 },
  avatar: { width: 72, height: 72, borderRadius: 36, justifyContent: "center", alignItems: "center", marginBottom: 16 },
  email: { fontSize: 16, fontFamily: "Inter_600SemiBold", marginBottom: 8 },
  tierBadge: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  tierText: { fontSize: 13, fontFamily: "Inter_700Bold" },
  section: { gap: 8 },
  menuItem: { flexDirection: "row", alignItems: "center", padding: 16, borderRadius: 12, borderWidth: 1, gap: 12 },
  menuIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: "center", alignItems: "center" },
  menuText: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center", padding: 32 },
  modalCard: { borderRadius: 16, padding: 24, width: "100%", maxWidth: 320, alignItems: "center" },
  modalIconWrap: { width: 64, height: 64, borderRadius: 32, justifyContent: "center", alignItems: "center", marginBottom: 16 },
  modalTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold", marginBottom: 8 },
  modalDesc: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20, marginBottom: 24 },
  modalActions: { flexDirection: "row", gap: 12, width: "100%" },
  modalBtn: { flex: 1, height: 44, borderRadius: 10, justifyContent: "center", alignItems: "center" },
  modalBtnText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
