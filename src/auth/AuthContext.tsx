import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";

export type UserMe = components["schemas"]["UserMe"];

interface AuthContextValue {
  user: UserMe | null;
  loading: boolean;
  selectedUnitId: string; // "all" or UUID
  setSelectedUnitId: (unitId: string) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("all");

  const refreshUser = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.GET("/api/v1/auth/me/");
      if (data) {
        setUser(data);
        window.localStorage.setItem("kbiz_pos_unlocked", "1");
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    await ensureCsrfCookie();
    await apiClient.POST("/api/v1/auth/logout/");
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, selectedUnitId, setSelectedUnitId, refreshUser, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
