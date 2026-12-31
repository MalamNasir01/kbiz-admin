import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { AdminShell } from "./components/AdminShell";
import { AuditLogPage } from "./pages/AuditLogPage";
import { CatalogPage } from "./pages/CatalogPage";
import { CropsPage } from "./pages/CropsPage";
import { DashboardHome } from "./pages/DashboardHome";
import { ExpensesPage } from "./pages/ExpensesPage";
import { InventoryPage } from "./pages/InventoryPage";
import { LoginPage } from "./pages/LoginPage";
import { OrdersPage } from "./pages/OrdersPage";
import { PoultryPage } from "./pages/PoultryPage";
import { PurchasingPage } from "./pages/PurchasingPage";
import { ReportsPage } from "./pages/ReportsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StaffPage } from "./pages/StaffPage";

const PosApp = lazy(() => import("./pos/PosApp"));

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <p style={{ padding: "2rem" }}>Loading session...</p>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PosRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const offlineUnlocked =
    typeof navigator !== "undefined" &&
    !navigator.onLine &&
    typeof window !== "undefined" &&
    window.localStorage.getItem("kbiz_pos_unlocked") === "1";

  if (loading && !offlineUnlocked) {
    return <p style={{ padding: "2rem" }}>Loading POS session...</p>;
  }
  if (!user && !offlineUnlocked) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AdminShell>{children}</AdminShell>
    </ProtectedRoute>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/pos/*"
            element={
              <PosRoute>
                <Suspense fallback={<p style={{ padding: "2rem" }}>Loading POS...</p>}>
                  <PosApp />
                </Suspense>
              </PosRoute>
            }
          />
          <Route
            path="/"
            element={
              <AdminRoute>
                <DashboardHome />
              </AdminRoute>
            }
          />
          <Route
            path="/catalog"
            element={
              <AdminRoute>
                <CatalogPage />
              </AdminRoute>
            }
          />
          <Route
            path="/inventory"
            element={
              <AdminRoute>
                <InventoryPage />
              </AdminRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <AdminRoute>
                <OrdersPage />
              </AdminRoute>
            }
          />
          <Route
            path="/purchasing"
            element={
              <AdminRoute>
                <PurchasingPage />
              </AdminRoute>
            }
          />
          <Route
            path="/poultry"
            element={
              <AdminRoute>
                <PoultryPage />
              </AdminRoute>
            }
          />
          <Route
            path="/crops"
            element={
              <AdminRoute>
                <CropsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/expenses"
            element={
              <AdminRoute>
                <ExpensesPage />
              </AdminRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <AdminRoute>
                <ReportsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/staff"
            element={
              <AdminRoute>
                <StaffPage />
              </AdminRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <AdminRoute>
                <SettingsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/audit"
            element={
              <AdminRoute>
                <AuditLogPage />
              </AdminRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
