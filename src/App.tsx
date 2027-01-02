import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { AdminShell } from "./components/AdminShell";
import { AnalysisPage } from "./pages/AnalysisPage";
import { AuditLogPage } from "./pages/AuditLogPage";
import { CropsPage } from "./pages/CropsPage";
import { DashboardHome } from "./pages/DashboardHome";
import { ExpensesPage } from "./pages/ExpensesPage";
import { StockPage } from "./pages/StockPage";
import { LoginPage } from "./pages/LoginPage";
import { OrdersPage } from "./pages/OrdersPage";
import { PaintsPage } from "./pages/PaintsPage";
import { PoultryPage } from "./pages/PoultryPage";
import { ReportsPage } from "./pages/ReportsPage";
import { ShopDetailsPage } from "./pages/ShopDetailsPage";
import { StaffPage } from "./pages/StaffPage";

const PosApp = lazy(() => import("./pos/PosApp"));

/** The admin is for the owner and managers. Storekeepers work only in the POS. */
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <p style={{ padding: "2rem" }}>Loading session...</p>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.role === "cashier") {
    return <Navigate to="/pos" replace />;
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
    return <LoginPage pos />;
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

/** Farm pages belong to their own business: switching back to paint leaves them. */
function FarmPage({
  flag,
  children,
}: {
  flag: "enable_poultry" | "enable_crops";
  children: React.ReactNode;
}) {
  const { unit } = useAuth();
  return unit?.[flag] ? <>{children}</> : <Navigate to="/" replace />;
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
            path="/products"
            element={
              <AdminRoute>
                <PaintsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/stock"
            element={
              <AdminRoute>
                <StockPage />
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
            path="/poultry"
            element={
              <AdminRoute>
                <FarmPage flag="enable_poultry">
                  <PoultryPage />
                </FarmPage>
              </AdminRoute>
            }
          />
          <Route
            path="/crops"
            element={
              <AdminRoute>
                <FarmPage flag="enable_crops">
                  <CropsPage />
                </FarmPage>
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
            path="/analysis"
            element={
              <AdminRoute>
                <AnalysisPage />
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
            path="/shop"
            element={
              <AdminRoute>
                <ShopDetailsPage />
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
          <Route path="/catalog" element={<Navigate to="/products" replace />} />
          <Route path="/inventory" element={<Navigate to="/stock" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
