import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from './lib/store.jsx';
import { getCurrentLang, translateDom } from './lib/translate.js';
import { AppShell, PublicLayout, RequireRole } from './components/layout.jsx';

// Public
import Home from './pages/public/Home.jsx';
import About from './pages/public/About.jsx';
import Rates from './pages/public/Rates.jsx';
import Contact from './pages/public/Contact.jsx';
import SignIn from './pages/public/SignIn.jsx';
import Register from './pages/public/Register.jsx';

// Customer app
import Dashboard from './pages/customer/Dashboard.jsx';
import Accounts from './pages/customer/Accounts.jsx';
import Transactions from './pages/customer/Transactions.jsx';
import TransactionDetail from './pages/customer/TransactionDetail.jsx';
import Transfer from './pages/customer/Transfer.jsx';
import Deposit from './pages/customer/Deposit.jsx';
import Wire from './pages/customer/Wire.jsx';
import Beneficiaries from './pages/customer/Beneficiaries.jsx';
import Cards from './pages/customer/Cards.jsx';
import Statements from './pages/customer/Statements.jsx';
import Profile from './pages/customer/Profile.jsx';
import Tickets from './pages/customer/Tickets.jsx';
import TicketDetail from './pages/customer/TicketDetail.jsx';

// Admin console
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminUsers from './pages/admin/AdminUsers.jsx';
import AdminAccounts from './pages/admin/AdminAccounts.jsx';
import AdminDeposits from './pages/admin/AdminDeposits.jsx';
import AdminWireTransfers from './pages/admin/AdminWireTransfers.jsx';
import AdminTransactionDetail from './pages/admin/AdminTransactionDetail.jsx';
import AdminTransactions from './pages/admin/AdminTransactions.jsx';
import AdminPendingTransfers from './pages/admin/AdminPendingTransfers.jsx';
import AdminNotices from './pages/admin/AdminNotices.jsx';
import AdminSettings from './pages/admin/AdminSettings.jsx';

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const { session } = useStore();

  // Remember the last protected route so a mobile "Desktop site" reload
  // (which can drop the URL hash and land on the public home) returns the
  // signed-in user to their portal instead of looking logged out.
  useEffect(() => {
    if (location.pathname.startsWith('/app') || location.pathname.startsWith('/admin')) {
      try {
        sessionStorage.setItem('steinberg-last-route', location.pathname);
      } catch {
        /* ignore */
      }
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!session || location.pathname !== '/') return;
    let last = '';
    try {
      last = sessionStorage.getItem('steinberg-last-route') || '';
    } catch {
      /* ignore */
    }
    const matchesRole =
      session.role === 'admin' ? last.startsWith('/admin') : last.startsWith('/app');
    const target = matchesRole
      ? last
      : session.role === 'admin'
        ? '/admin'
        : '/app';
    navigate(target, { replace: true });
  }, [session, location.pathname, navigate]);

  // Keep the in-place translation applied after page changes
  useEffect(() => {
    if (getCurrentLang() === 'en') return undefined;
    const t = setTimeout(() => translateDom(getCurrentLang()), 350);
    return () => clearTimeout(t);
  }, [location.pathname]);

  return (
    <div className="page-fade" key={location.pathname}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/rates" element={<Rates />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/register" element={<Register />} />
      </Route>

      {/* Customer portal — customer role only */}
      <Route path="/app" element={<RequireRole role="customer" />}>
        <Route element={<AppShell role="customer" />}>
          <Route index element={<Dashboard />} />
          <Route path="dashboard" element={<Navigate to="/app" replace />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="transactions/:id" element={<TransactionDetail />} />
          <Route path="transfer" element={<Transfer />} />
          <Route path="deposit" element={<Deposit />} />
          <Route path="wire" element={<Wire />} />
          <Route path="beneficiaries" element={<Beneficiaries />} />
          <Route path="cards" element={<Cards />} />
          <Route path="statements" element={<Statements />} />
          <Route path="profile" element={<Profile />} />
          <Route path="tickets" element={<Tickets />} />
          <Route path="tickets/:id" element={<TicketDetail />} />
        </Route>
      </Route>

      {/* Admin console — admin role only */}
      <Route path="/admin" element={<RequireRole role="admin" />}>
        <Route element={<AppShell role="admin" />}>
          <Route index element={<AdminDashboard />} />
          <Route path="dashboard" element={<Navigate to="/admin" replace />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="accounts" element={<AdminAccounts />} />
          <Route path="deposits" element={<AdminDeposits />} />
          <Route path="wire-transfers" element={<AdminWireTransfers />} />
          <Route path="transactions/:id" element={<AdminTransactionDetail />} />
          <Route path="transactions" element={<AdminTransactions />} />
          <Route path="pending-transfers" element={<AdminPendingTransfers />} />
          <Route path="notices" element={<AdminNotices />} />
          <Route path="settings" element={<AdminSettings />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </div>
  );
}
