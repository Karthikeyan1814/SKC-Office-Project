import { Routes, Route, Navigate } from 'react-router-dom'
import { lazy, Suspense, useEffect } from 'react'
import './App.css'

// Public Pages & Eager Core Shell
import Home from './pages/Home'
import HomeRoute from './routes/HomeRoute'
import ProductionRoute from './routes/ProductionRoutes'
import LoadingAnimation from './components/LoadingAnimation'

// Lazy-Loaded Secondary & Portal Pages (Code Splitting for Fast Initial Load)
const ActDetails = lazy(() => import('./pages/Actdetails'))
const SignIn = lazy(() => import('./pages/SignIn'))
const AdminRoutes = lazy(() => import('./routes/AdminRoutes'))
const StaffRoutes = lazy(() => import('./routes/StaffRoutes'))
const ClientRoutes = lazy(() => import('./routes/ClientRoutes'))

// Admin Pages (Lazy)
const Overview = lazy(() => import('./pages/Overview'))
const ClientDetails = lazy(() => import('./pages/ClientDetails'))
const CustomizableClientForm = lazy(() => import('./pages/Settings/CustomizableClientForm'))
const HomePageMasterSettings = lazy(() => import('./pages/admin/HomePageMasterSettings'))
const FileManagementPage = lazy(() => import('./pages/admin/FileManagementPage'))
const BillingInvoiceReceiptPage = lazy(() => import('./pages/admin/BillingInvoiceReceiptPage'))
const TransactionHistoryPage = lazy(() => import('./pages/admin/TransactionHistoryPage'))
const MembershipManagePage = lazy(() => import('./pages/admin/MembershipManagePage'))
const AccessManagementPage = lazy(() => import('./pages/admin/AccessManagementPage'))
const AdminAppointmentsPage = lazy(() => import('./pages/admin/AdminAppointmentsPage'))
const AdminNotificationsPage = lazy(() => import('./pages/admin/AdminNotificationsPage'))
const AdminProfilePage = lazy(() => import('./pages/admin/AdminProfilePage'))
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'))

// Staff Pages (Lazy)
const StaffOverview = lazy(() => import('./pages/staff/StaffOverview'))
const StaffClientDetails = lazy(() => import('./pages/staff/StaffClientDetails'))
const StaffFileManagement = lazy(() => import('./pages/staff/StaffFileManagement'))
const StaffAppointments = lazy(() => import('./pages/staff/StaffAppointments'))
const StaffNotifications = lazy(() => import('./pages/staff/StaffNotifications'))
const StaffProfile = lazy(() => import('./pages/staff/StaffProfile'))

// Client Pages (Lazy)
const ClientOverview = lazy(() => import('./pages/client/ClientOverview'))
const ClientFilesPage = lazy(() => import('./pages/client/ClientFilesPage'))
const ClientAppointments = lazy(() => import('./pages/client/ClientAppointments'))
const ClientNotifications = lazy(() => import('./pages/client/ClientNotifications'))
const ClientProfile = lazy(() => import('./pages/client/ClientProfile'))
const ClientMembership = lazy(() => import('./pages/client/ClientMembership'))
const ClientMembershipRequest = lazy(() => import('./pages/client/ClientMembershipRequest'))
const ClientBillingPage = lazy(() => import('./pages/client/ClientBillingPage'))

// Utility Pages (Lazy)
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const UnauthorizedPage = lazy(() => import('./pages/UnauthorizedPage'))

// Global notification provider
import { Toaster } from 'react-hot-toast'
import ThemeCustomizerModal from './components/ThemeCustomizerModal'
import PublicBookingModal from './components/PublicBookingModal'
import { enforceTokenExpiryCheck } from './utils/tokenHelper'

function App() {
  useEffect(() => {
    // Initial check on mount
    enforceTokenExpiryCheck();

    // Periodic check every 5 minutes
    const interval = setInterval(() => {
      enforceTokenExpiryCheck();
    }, 5 * 60 * 1000);

    // Check on window/tab focus
    const handleFocus = () => {
      enforceTokenExpiryCheck();
    };

    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  return (
    <>
      <ThemeCustomizerModal />
      <PublicBookingModal />
      <Toaster
        position="top-right"
        containerStyle={{ zIndex: 9999999 }}
        toastOptions={{
          duration: 4000,
          style: {
            background: 'var(--primary, #1e1b4b)',
            color: '#ffffff',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            fontFamily: 'var(--font2, sans-serif)',
            borderRadius: '12px',
            padding: '14px 18px',
            boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
          },
          success: {
            iconTheme: { primary: '#22c55e', secondary: '#ffffff' },
          },
          error: {
            iconTheme: { primary: '#ef4444', secondary: '#ffffff' },
          },
        }}
      />

      <Suspense fallback={<LoadingAnimation />}>
        <Routes>
        {/* ─── PUBLIC ROUTES ──────────────────────────────────── */}
        <Route path="/" element={<HomeRoute />}>
          <Route index element={<Home />} />
          <Route path="membership" element={<Navigate to="/" replace />} />
          <Route path="actDetails" element={<ActDetails />} />
          <Route path="SignIn" element={<SignIn />} />
        </Route>

        {/* ─── ADMIN ROUTES ───────────────────────────────────── */}
        <Route element={<ProductionRoute allowedRole="ADMIN" />}>
          <Route path="/Admin" element={<AdminRoutes />}>
            <Route index element={<Overview />} />
            <Route path="Overview" element={<Overview />} />
            <Route path="ClientDetails" element={<ClientDetails />} />
            <Route path="EditClientForm" element={<CustomizableClientForm />} />
            <Route path="HomePageCMS" element={<HomePageMasterSettings />} />
            <Route path="HomeContent" element={<HomePageMasterSettings />} />
            <Route path="FileManagement" element={<FileManagementPage />} />
            <Route path="Billing" element={<BillingInvoiceReceiptPage />} />
            <Route path="InvoiceReceipt" element={<BillingInvoiceReceiptPage />} />
            <Route path="TransactionHistory" element={<TransactionHistoryPage />} />
            <Route path="Membership" element={<MembershipManagePage />} />
            <Route path="AccessManagement" element={<AccessManagementPage />} />
            <Route path="Appointments" element={<AdminAppointmentsPage />} />
            <Route path="Notifications" element={<AdminNotificationsPage />} />
            <Route path="Profile" element={<AdminProfilePage />} />
            <Route path="Settings" element={<AdminSettingsPage />} />
          </Route>
        </Route>

        {/* ─── STAFF ROUTES ───────────────────────────────────── */}
        <Route element={<ProductionRoute allowedRole="STAFF" />}>
          <Route path="/Staff" element={<StaffRoutes />}>
            <Route index element={<StaffOverview />} />
            <Route path="ClientDetails" element={<StaffClientDetails />} />
            <Route path="FileManagement" element={<StaffFileManagement />} />
            <Route path="Appointments" element={<StaffAppointments />} />
            <Route path="Notifications" element={<StaffNotifications />} />
            <Route path="Profile" element={<StaffProfile />} />
          </Route>
        </Route>

        {/* ─── CLIENT ROUTES ───────────────────────────────────── */}
        <Route element={<ProductionRoute allowedRole="CLIENT" />}>
          <Route path="/Client" element={<ClientRoutes />}>
            <Route index element={<ClientOverview />} />
            <Route path="Files" element={<ClientFilesPage />} />
            <Route path="Appointments" element={<ClientAppointments />} />
            <Route path="Notifications" element={<ClientNotifications />} />
            <Route path="Profile" element={<ClientProfile />} />
            <Route path="Membership" element={<ClientMembership />} />
            <Route path="Membership-Request" element={<ClientMembershipRequest />} />
            <Route path="Billing" element={<ClientBillingPage />} />
            <Route path="Invoices" element={<ClientBillingPage />} />
          </Route>
        </Route>

        {/* ─── UTILITY ROUTES ─────────────────────────────────── */}
        <Route path="/Unauthorized" element={<UnauthorizedPage />} />
        <Route path="/Loading" element={<LoadingAnimation />} />
        <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  )
}

export default App
