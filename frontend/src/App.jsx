import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LangProvider } from './context/LangContext';
import { ToastProvider } from './context/ToastContext';
import { SessionExpiredProvider } from './context/SessionExpiredContext';
import { RequireRole, RequireGuest } from './routes/guards';

// Auth pages
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';

// Common
import AccessDeniedPage from './pages/common/AccessDeniedPage';

// Customer
import CustomerDashboard from './pages/customer/CustomerDashboard';
import OrderMedicinesPage from './pages/customer/OrderMedicinesPage';
import MyOrdersPage from './pages/customer/MyOrdersPage';
import TakeBackPage from './pages/customer/TakeBackPage';
import ImpactPage from './pages/customer/ImpactPage';

// Pharmacist
import PharmacistReviewPage from './pages/pharmacist/PharmacistReviewPage';
import PharmacistOrdersPage from './pages/pharmacist/PharmacistOrdersPage';

// Partner
import PartnerRequestsPage from './pages/partner/PartnerRequestsPage';

// Admin
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminOrdersInventoryPage from './pages/admin/AdminOrdersInventoryPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminAuditLogPage from './pages/admin/AdminAuditLogPage';

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  const map = {
    CUSTOMER: '/customer/dashboard',
    PHARMACIST: '/pharmacist/review',
    COLLECTION_PARTNER: '/partner/requests',
    ADMIN: '/admin/dashboard',
  };
  return <Navigate to={map[user.role] || '/login'} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <LangProvider>
        <AuthProvider>
          <ToastProvider>
            <SessionExpiredProvider>
            <Routes>
              {/* Root redirect */}
              <Route path="/" element={<RootRedirect />} />

              {/* Auth (guest only) */}
              <Route path="/login"           element={<RequireGuest><LoginPage /></RequireGuest>} />
              <Route path="/register"        element={<RequireGuest><RegisterPage /></RequireGuest>} />
              <Route path="/forgot-password" element={<RequireGuest><ForgotPasswordPage /></RequireGuest>} />

              {/* Access denied */}
              <Route path="/access-denied" element={<AccessDeniedPage />} />

              {/* Customer */}
              <Route path="/customer/dashboard" element={<RequireRole allowedRoles={['CUSTOMER']}><CustomerDashboard /></RequireRole>} />
              <Route path="/customer/order"     element={<RequireRole allowedRoles={['CUSTOMER']}><OrderMedicinesPage /></RequireRole>} />
              <Route path="/customer/orders"    element={<RequireRole allowedRoles={['CUSTOMER']}><MyOrdersPage /></RequireRole>} />
              <Route path="/customer/takeback"  element={<RequireRole allowedRoles={['CUSTOMER']}><TakeBackPage /></RequireRole>} />
              <Route path="/customer/impact"    element={<RequireRole allowedRoles={['CUSTOMER']}><ImpactPage /></RequireRole>} />

              {/* Pharmacist */}
              <Route path="/pharmacist/review"  element={<RequireRole allowedRoles={['PHARMACIST']}><PharmacistReviewPage /></RequireRole>} />
              <Route path="/pharmacist/orders"  element={<RequireRole allowedRoles={['PHARMACIST']}><PharmacistOrdersPage /></RequireRole>} />

              {/* Partner */}
              <Route path="/partner/requests"   element={<RequireRole allowedRoles={['COLLECTION_PARTNER']}><PartnerRequestsPage /></RequireRole>} />

              {/* Admin */}
              <Route path="/admin/dashboard"        element={<RequireRole allowedRoles={['ADMIN']}><AdminDashboardPage /></RequireRole>} />
              <Route path="/admin/orders-inventory" element={<RequireRole allowedRoles={['ADMIN']}><AdminOrdersInventoryPage /></RequireRole>} />
              <Route path="/admin/users"            element={<RequireRole allowedRoles={['ADMIN']}><AdminUsersPage /></RequireRole>} />
              <Route path="/admin/audit-log"        element={<RequireRole allowedRoles={['ADMIN']}><AdminAuditLogPage /></RequireRole>} />

              {/* 404 fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </SessionExpiredProvider>
          </ToastProvider>
        </AuthProvider>
      </LangProvider>
    </BrowserRouter>
  );
}
