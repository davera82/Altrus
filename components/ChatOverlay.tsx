import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  useColorScheme,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Dimensions,
  Animated,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fetch } from "expo/fetch";
import Colors from "@/constants/colors";
import { getApiUrl, apiRequest } from "@/lib/query-client";
import { useAuth } from "@/contexts/AuthContext";
import { UpgradePrompt } from "@/components/UpgradePrompt";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

function stripMarkdown(text: string): string {
  let result = text;
  result = result.replace(/^#{1,6}\s+/gm, "");
  result = result.replace(/\*\*\*(.+?)\*\*\*/g, "$1");
  result = result.replace(/\*\*(.+?)\*\*/g, "$1");
  result = result.replace(/\*(.+?)\*/g, "$1");
  result = result.replace(/___(.+?)___/g, "$1");
  result = result.replace(/__(.+?)__/g, "$1");
  result = result.replace(/_(.+?)_/g, "$1");
  result = result.replace(/^[\s]*[-*+]\s+/gm, "  ");
  result = result.replace(/`{3}[\s\S]*?`{3}/g, (match) => match.replace(/`{3}\w*\n?/g, "").trim());
  result = result.replace(/`([^`]+)`/g, "$1");
  result = result.replace(/^\s*---+\s*$/gm, "");
  result = result.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  return result;
}

let msgCounter = 0;
function genId() {
  return `msg_${Date.now()}_${++msgCounter}`;
}

function TypingIndicator({ color }: { color: string }) {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animate = (dot: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0, duration: 300, useNativeDriver: true }),
          Animated.delay(600 - delay),
        ])
      );
    };
    const a1 = animate(dot1, 0);
    const a2 = animate(dot2, 200);
    const a3 = animate(dot3, 400);
    a1.start();
    a2.start();
    a3.start();
    return () => { a1.stop(); a2.stop(); a3.stop(); };
  }, []);

  const dotStyle = (anim: Animated.Value) => ({
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: color,
    marginHorizontal: 2,
    opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
    transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }],
  });

  return (
    <View style={styles.typingRow}>
      <Animated.View style={dotStyle(dot1)} />
      <Animated.View style={dotStyle(dot2)} />
      <Animated.View style={dotStyle(dot3)} />
    </View>
  );
}

export function ChatFAB() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const [visible, setVisible] = useState(false);

  const bottomOffset = isWeb ? 84 + 34 : 90 + insets.bottom;

  return (
    <>
      <TouchableOpacity
        style={[
          styles.fab,
          {
            backgroundColor: Colors.petrol,
            bottom: bottomOffset,
            right: 16,
          },
        ]}
        onPress={() => setVisible(true)}
        activeOpacity={0.8}
        testID="chat-fab"
        accessibilityLabel="Abrir chat de consultas"
        accessibilityRole="button"
      >
        <Ionicons name="chatbubble-ellipses" size={26} color="#FFFFFF" />
      </TouchableOpacity>

      <Modal
        visible={visible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setVisible(false)}
      >
        <ChatModal onClose={() => setVisible(false)} />
      </Modal>
    </>
  );
}

function ChatModal({ onClose }: { onClose: () => void }) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const { user, token } = useAuth();
  const tier = user?.subscriptionTier ?? "basico";

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [chatUsage, setChatUsage] = useState<{ used: number; limit: number } | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const displayedParasRef = useRef(0);
  const streamDoneRef = useRef(false);

  useEffect(() => {
    if (tier === "pro") {
      apiRequest("GET", "/api/chat/usage")
        .then(res => res.json())
        .then(data => setChatUsage({ used: data.used ?? 0, limit: data.limit ?? 5 }))
        .catch(() => {});
    }
  }, [tier]);

  const scrollToEnd = useCallback(() => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading) return;

    const userMsg: ChatMessage = { id: genId(), role: "user", content: text.trim() };
    const assistantMsgId = genId();

    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);
    setIsTyping(true);
    streamDoneRef.current = false;
    displayedParasRef.current = 0;
    scrollToEnd();

    try {
      const apiMessages = [...messages, userMsg].map(m => ({
        role: m.role,
        content: m.content,
      }));

      const baseUrl = getApiUrl();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const response = await fetch(new URL("/api/chat", baseUrl).toString(), {
        method: "POST",
        headers,
        body: JSON.stringify({ messages: apiMessages }),
      });

      if (response.status === 429) {
        setRateLimited(true);
        throw new Error("Has alcanzado el límite de consultas diarias. Actualiza a Asesor para consultas ilimitadas.");
      }
      if (!response.ok) {
        throw new Error(`Error ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No reader");

      const decoder = new TextDecoder();
      let buffer = "";
      let fullContent = "";
      let addedAssistantMsg = false;
      let lastParaUpdate = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6));
            if (event.content) {
              fullContent += event.content;
              const cleaned = stripMarkdown(fullContent);
              const paragraphs = cleaned.split(/\n\n+/).filter(p => p.trim());
              const now = Date.now();
              const newParaCount = paragraphs.length;

              if (!addedAssistantMsg) {
                setIsTyping(false);
                addedAssistantMsg = true;
                const firstPara = paragraphs[0] || "";
                setMessages(prev => [...prev, {
                  id: assistantMsgId,
                  role: "assistant",
                  content: firstPara,
                  isStreaming: true,
                }]);
                displayedParasRef.current = 1;
                lastParaUpdate = now;
                scrollToEnd();
              } else if (newParaCount > displayedParasRef.current && now - lastParaUpdate > 1500) {
                displayedParasRef.current = newParaCount;
                lastParaUpdate = now;
                const visibleContent = paragraphs.slice(0, newParaCount).join("\n\n");
                setMessages(prev =>
                  prev.map(m =>
                    m.id === assistantMsgId
                      ? { ...m, content: visibleContent }
                      : m
                  )
                );
                scrollToEnd();
              } else if (newParaCount <= displayedParasRef.current) {
                const visibleContent = paragraphs.slice(0, displayedParasRef.current).join("\n\n");
                setMessages(prev =>
                  prev.map(m =>
                    m.id === assistantMsgId
                      ? { ...m, content: visibleContent }
                      : m
                  )
                );
              }
            }
            if (event.done) {
              streamDoneRef.current = true;
            }
            if (event.error) {
              throw new Error(event.error);
            }
          } catch (e) {
            if (!(e instanceof SyntaxError)) throw e;
          }
        }
      }

      const finalCleaned = stripMarkdown(fullContent);

      if (!addedAssistantMsg) {
        setIsTyping(false);
        setMessages(prev => [...prev, {
          id: assistantMsgId,
          role: "assistant",
          content: finalCleaned,
          isStreaming: false,
        }]);
      } else {
        const paragraphs = finalCleaned.split(/\n\n+/).filter(p => p.trim());
        const totalParas = paragraphs.length;

        if (displayedParasRef.current < totalParas) {
          const revealRemaining = async () => {
            for (let i = displayedParasRef.current; i < totalParas; i++) {
              await new Promise(r => setTimeout(r, 1500));
              const visibleContent = paragraphs.slice(0, i + 1).join("\n\n");
              setMessages(prev =>
                prev.map(m =>
                  m.id === assistantMsgId
                    ? { ...m, content: visibleContent }
                    : m
                )
              );
              scrollToEnd();
            }
            setMessages(prev =>
              prev.map(m =>
                m.id === assistantMsgId
                  ? { ...m, isStreaming: false }
                  : m
              )
            );
          };
          await revealRemaining();
        } else {
          setMessages(prev =>
            prev.map(m =>
              m.id === assistantMsgId
                ? { ...m, content: finalCleaned, isStreaming: false }
                : m
            )
          );
        }
      }
      if (tier === "pro") {
        apiRequest("GET", "/api/chat/usage")
          .then(res => res.json())
          .then(data => setChatUsage({ used: data.used ?? 0, limit: data.limit ?? 5 }))
          .catch(() => {});
      }
    } catch (error: any) {
      setIsTyping(false);
      const errorMsg = error?.message?.includes("límite")
        ? error.message
        : "Lo siento, hubo un error al procesar tu consulta. Intenta de nuevo.";
      setMessages(prev => {
        const hasAssistant = prev.some(m => m.id === assistantMsgId);
        if (hasAssistant) {
          return prev.map(m =>
            m.id === assistantMsgId
              ? { ...m, content: errorMsg, isStreaming: false }
              : m
          );
        }
        return [...prev, {
          id: assistantMsgId,
          role: "assistant",
          content: errorMsg,
          isStreaming: false,
        }];
      });
    } finally {
      setIsLoading(false);
      setIsTyping(false);
      scrollToEnd();
    }
  }, [messages, isLoading, scrollToEnd, token, tier]);

  useEffect(() => {
    if (messages.length > 0) scrollToEnd();
  }, [messages.length]);

  const renderMessage = useCallback(({ item }: { item: ChatMessage }) => {
    const isUser = item.role === "user";
    return (
      <View style={[styles.messageBubbleRow, isUser ? styles.userRow : styles.assistantRow]}>
        {!isUser && (
          <View style={[styles.avatar, { backgroundColor: colors.tint }]}>
            <Ionicons name="sparkles" size={14} color="#FFFFFF" />
          </View>
        )}
        <View
          style={[
            styles.messageBubble,
            isUser
              ? { backgroundColor: colors.tint, borderBottomRightRadius: 4 }
              : { backgroundColor: isDark ? Colors.navyLight : "#F1F5F9", borderBottomLeftRadius: 4 },
          ]}
        >
          <Text
            style={[
              styles.messageText,
              { color: isUser ? "#FFFFFF" : colors.text },
            ]}
          >
            {item.content}
          </Text>
          {item.isStreaming && item.content.length > 0 && (
            <View style={styles.streamingDot}>
              <ActivityIndicator size="small" color={colors.tint} />
            </View>
          )}
        </View>
      </View>
    );
  }, [colors, isDark]);

  const renderTypingBubble = useCallback(() => {
    if (!isTyping) return null;
    return (
      <View style={[styles.messageBubbleRow, styles.assistantRow]}>
        <View style={[styles.avatar, { backgroundColor: colors.tint }]}>
          <Ionicons name="sparkles" size={14} color="#FFFFFF" />
        </View>
        <View
          style={[
            styles.messageBubble,
            { backgroundColor: isDark ? Colors.navyLight : "#F1F5F9", borderBottomLeftRadius: 4, paddingVertical: 14 },
          ]}
        >
          <TypingIndicator color={colors.tint} />
        </View>
      </View>
    );
  }, [isTyping, colors, isDark]);

  const renderEmptyState = useCallback(() => (
    <View style={styles.emptyState}>
      <View style={[styles.emptyIcon, { backgroundColor: isDark ? Colors.navyLight : "#F1F5F9" }]}>
        <Ionicons name="chatbubbles" size={40} color={colors.tint} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        Hola, soy Altrus
      </Text>
      <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
        Consulta información sobre fondos mutuos chilenos: rentabilidad, riesgo, costos y comparaciones.
      </Text>
    </View>
  ), [colors, isDark]);

  const topPadding = isWeb ? 67 : 0;

  const listFooter = renderTypingBubble();

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
    >
      <View style={[styles.header, { backgroundColor: isDark ? Colors.navy : Colors.deepBlue, paddingTop: insets.top + (isWeb ? topPadding : 12) }]}>
        <TouchableOpacity
          onPress={onClose}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.closeButton}
          accessibilityLabel="Cerrar chat"
          accessibilityRole="button"
        >
          <Ionicons name="chevron-down" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Altrus</Text>
          <Text style={styles.headerSubtitle}>
            {isTyping ? "escribiendo..." : "Información de Fondos Mutuos"}
          </Text>
        </View>
        {messages.length > 0 && (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={() => setMessages([])}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityLabel="Borrar historial de chat"
            accessibilityRole="button"
          >
            <Ionicons name="trash-outline" size={20} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      {tier === "basico" ? (
        <View style={styles.upgradeContainer}>
          <UpgradePrompt
            feature="Asistente IA"
            description="Suscríbase a Pro para acceder al asistente financiero inteligente"
          />
        </View>
      ) : (
        <>
          {messages.length === 0 && !isTyping ? (
            renderEmptyState()
          ) : (
            <FlatList
              ref={flatListRef}
              data={messages}
              keyExtractor={(item) => item.id}
              renderItem={renderMessage}
              ListFooterComponent={listFooter}
              contentContainerStyle={[styles.messagesList, { paddingBottom: 16 }]}
              showsVerticalScrollIndicator={false}
              scrollEnabled={!!messages.length || isTyping}
              onContentSizeChange={scrollToEnd}
            />
          )}

          <View style={[styles.inputContainer, { backgroundColor: colors.background, borderTopColor: colors.separator, paddingBottom: Math.max(insets.bottom, isWeb ? 34 : 8) }]}>
            {tier === "pro" && chatUsage && (
              <View style={styles.usageRow}>
                <Text style={[styles.usageText, { color: chatUsage.used >= chatUsage.limit ? colors.negative : colors.textTertiary }]}>
                  {chatUsage.used}/{chatUsage.limit} consultas hoy
                </Text>
              </View>
            )}
            <View style={[styles.inputRow, { backgroundColor: isDark ? Colors.navyLight : "#F1F5F9", borderColor: colors.cardBorder }]}>
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder="Escribe tu consulta..."
                placeholderTextColor={colors.textTertiary}
                value={input}
                onChangeText={setInput}
                multiline
                maxLength={500}
                editable={!isLoading}
                onSubmitEditing={() => sendMessage(input)}
                returnKeyType="send"
                blurOnSubmit={false}
              />
              <TouchableOpacity
                testID="chat-send-btn"
                style={[styles.sendButton, { backgroundColor: input.trim() && !isLoading ? colors.tint : isDark ? "#243452" : "#E2E8F0" }]}
                onPress={() => sendMessage(input)}
                disabled={!input.trim() || isLoading}
                activeOpacity={0.7}
                accessibilityLabel="Enviar mensaje"
                accessibilityRole="button"
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="send" size={18} color={input.trim() ? "#FFFFFF" : colors.textTertiary} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    zIndex: 1000,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    marginLeft: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: "#FFFFFF",
  },
  headerSubtitle: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "#94A3B8",
    marginTop: 1,
  },
  clearBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  messagesList: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  messageBubbleRow: {
    flexDirection: "row",
    marginBottom: 12,
    alignItems: "flex-end",
  },
  userRow: {
    justifyContent: "flex-end",
  },
  assistantRow: {
    justifyContent: "flex-start",
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
    marginBottom: 2,
  },
  messageBubble: {
    maxWidth: "78%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
  },
  messageText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 22,
  },
  streamingDot: {
    marginTop: 4,
  },
  typingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 20,
    paddingHorizontal: 4,
  },
  inputContainer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 24,
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 4,
    paddingVertical: 4,
    minHeight: 48,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    maxHeight: 100,
    paddingVertical: 8,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 6,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  upgradeContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  usageRow: {
    alignItems: "center",
    marginBottom: 6,
  },
  usageText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
});
