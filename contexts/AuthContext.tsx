import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { getApiUrl, setAuthToken, queryClient } from "@/lib/query-client";
import { fetch } from "expo/fetch";
import { loginRevenueCat, logoutRevenueCat } from "@/lib/revenuecat";

const TOKEN_KEY = "altrus_auth_token";

interface AuthUser {
  id: string;
  email: string;
  subscriptionTier: "basico" | "pro" | "asesor";
  emailVerified?: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<{ emailVerificationSent: boolean }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateTier: (tier: "basico" | "pro" | "asesor") => void;
  resendVerification: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function storeToken(token: string) {
  if (Platform.OS === "web") {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  }
}

async function getStoredToken(): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      return localStorage.getItem(TOKEN_KEY);
    }
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

async function removeToken() {
  if (Platform.OS === "web") {
    localStorage.removeItem(TOKEN_KEY);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const apiFetch = useCallback(async (path: string, options?: RequestInit) => {
    const baseUrl = getApiUrl();
    const url = new URL(path, baseUrl);
    return fetch(url.toString(), {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });
  }, []);

  const restoreSession = useCallback(async () => {
    try {
      const stored = await getStoredToken();
      if (!stored) {
        setIsLoading(false);
        return;
      }
      setAuthToken(stored);
      const res = await apiFetch("/api/auth/me", {
        headers: { Authorization: `Bearer ${stored}` },
      });
      if (res.ok) {
        const userData = await res.json();
        setUser(userData);
        setToken(stored);
        loginRevenueCat(userData.id);
        queryClient.invalidateQueries();
      } else {
        await removeToken();
        setAuthToken(null);
      }
    } catch {
      await removeToken();
      setAuthToken(null);
    } finally {
      setIsLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Error al iniciar sesión");
    await storeToken(data.token);
    setAuthToken(data.token);
    setUser(data.user);
    setToken(data.token);
    loginRevenueCat(data.user.id);
    queryClient.clear();
  }, [apiFetch]);

  const register = useCallback(async (email: string, password: string) => {
    const res = await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Error al crear cuenta");
    await storeToken(data.token);
    setAuthToken(data.token);
    setUser(data.user);
    setToken(data.token);
    loginRevenueCat(data.user.id);
    queryClient.clear();
    return { emailVerificationSent: data.emailVerificationSent || false };
  }, [apiFetch]);

  const logout = useCallback(async () => {
    await removeToken();
    setAuthToken(null);
    setUser(null);
    setToken(null);
    logoutRevenueCat();
    queryClient.clear();
  }, []);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiFetch("/api/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const userData = await res.json();
        setUser(userData);
      }
    } catch {}
  }, [token, apiFetch]);

  const updateTier = useCallback((tier: "basico" | "pro" | "asesor") => {
    setUser((prev) => prev ? { ...prev, subscriptionTier: tier } : null);
  }, []);

  const resendVerification = useCallback(async () => {
    if (!token) return false;
    try {
      const res = await apiFetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      return data.sent === true;
    } catch {
      return false;
    }
  }, [token, apiFetch]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!user,
        login,
        register,
        logout,
        refreshUser,
        updateTier,
        resendVerification,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
