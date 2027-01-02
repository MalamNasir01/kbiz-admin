import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { apiClient, ensureCsrfCookie } from "../api/client";
import type { components } from "../api/schema";
import { pickUnit, type BusinessUnit } from "../lib/shop";

export type UserMe = components["schemas"]["UserMe"];

interface AuthContextValue {
  user: UserMe | null;
  loading: boolean;
  units: BusinessUnit[];
  /** The business being looked at now. Every page shows only its records. */
  unit: BusinessUnit | undefined;
  selectedUnitId: string; // "all" (no business yet) or UUID
  setSelectedUnitId: (unitId: string) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const REMEMBERED_UNIT = "kbiz_admin_unit";

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [units, setUnits] = useState<BusinessUnit[]>([]);
  const [selectedUnitId, setSelected] = useState<string>("all");

  const setSelectedUnitId = useCallback((id: string) => {
    window.sessionStorage.setItem(REMEMBERED_UNIT, id);
    setSelected(id);
  }, []);

  const refreshUser = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.GET("/api/v1/auth/me/");
      if (data) {
        // Choose the business before any page loads, so other businesses' records never flash up
        const found = await apiClient.GET("/api/v1/business-units/").catch(() => null);
        const list = (found?.data?.results ?? []).filter((u) => u.is_active !== false);
        setUnits(list);
        setSelected(pickUnit(list, window.sessionStorage.getItem(REMEMBERED_UNIT)));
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
    window.sessionStorage.removeItem(REMEMBERED_UNIT);
    window.localStorage.removeItem("kbiz_pos_unlocked"); // Signed out also means signed out offline
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        units,
        unit: units.find((u) => u.id === selectedUnitId),
        selectedUnitId,
        setSelectedUnitId,
        refreshUser,
        logout,
      }}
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
