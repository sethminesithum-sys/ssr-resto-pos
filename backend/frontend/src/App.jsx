import ClothingQuickLinks from './ClothingQuickLinks';
import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';

import LandingPage from './pages/LandingPage';
import UnifiedRegister from './pages/UnifiedRegister';
import Login from './pages/Login';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';
import SubscriptionPlans from './pages/SubscriptionPlans';
import Dashboard from './pages/Dashboard';
import SuperAdmin from './pages/SuperAdmin';
import AdminPanel from './pages/AdminPanel';

import EducationRegister from './education/EducationRegister';
import EducationLogin from './education/EducationLogin';
import EducationDashboard from './education/EducationDashboard';

const API_BASE = import.meta.env?.VITE_API_URL || 'https://ssr-resto-pos-backend.onrender.com';

function getStoredUserEmail() {
  try {
    const directEmail = localStorage.getItem('userEmail') || localStorage.getItem('email');
    if (directEmail) return directEmail;

    const rawUser = localStorage.getItem('user') || localStorage.getItem('restaurant') || localStorage.getItem('ssrUser');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      return parsed?.email || parsed?.user?.email || parsed?.restaurant?.email || null;
    }
  } catch (e) {
    // Safe fallback if storage is unreadable
  }
  return null;
}

function hasPromoOrAccess() {
  try {
    if (localStorage.getItem('ssr_has_promo') === 'true') return true;
    if (localStorage.getItem('ssr_selected_plan')) return true;

    const rawUser = localStorage.getItem('user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed?.hasPromoCode || parsed?.promoCode || parsed?.isTrial || parsed?.selectedPlan || parsed?.hasSelectedPlan) {
        return true;
      }
    }

    const rawTrial = localStorage.getItem('trialStatus');
    if (rawTrial) {
      const parsedTrial = JSON.parse(rawTrial);
      if (parsedTrial?.hasPromoCode || parsedTrial?.isTrial || parsedTrial?.hasSelectedPlan) {
        return true;
      }
    }
  } catch (e) {
    // Safe fallback
  }
  return false;
}

function ProtectedDashboardRoute({ children }) {
  const location = useLocation();
  const [status, setStatus] = useState({ checking: true, locked: false, isTrialExpired: false, needsSubscription: false });

  useEffect(() => {
    let active = true;

    // Promo code එකක් නැත්නම් (සහ plan එකක් තෝරලා නැත්නම්) කෙළින්ම Subscription page එකට යවනවා
    if (!hasPromoOrAccess()) {
      if (active) {
        setStatus({ checking: false, locked: false, isTrialExpired: false, needsSubscription: true });
      }
      return;
    }

    const email = getStoredUserEmail();

    if (!email) {
      if (active) setStatus({ checking: false, locked: false, isTrialExpired: false, needsSubscription: false });
      return;
    }

    fetch(`${API_BASE}/api/trial-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data?.success && data?.locked) {
          setStatus({
            checking: false,
            locked: true,
            isTrialExpired: Boolean(data?.isTrialExpired),
            daysRemaining: data?.daysRemaining ?? 0,
            needsSubscription: false
          });
        } else {
          setStatus({ checking: false, locked: false, isTrialExpired: false, needsSubscription: false });
        }
      })
      .catch(() => {
        if (active) setStatus({ checking: false, locked: false, isTrialExpired: false, needsSubscription: false });
      });

    return () => {
      active = false;
    };
  }, [location.pathname]);

  if (status.checking) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', color: '#fff' }}>
        Checking account status...
      </div>
    );
  }

  if (status.needsSubscription) {
    return <Navigate to="/subscription-plans" replace />;
  }

  if (status.locked) {
    return (
      <Navigate
        to="/subscription-plans"
        replace
        state={{
          trialExpired: status.isTrialExpired,
          fromDashboard: true,
          message: 'Your 7-day trial has expired. Please select a plan to continue using SSR Resto POS.'
        }}
      />
    );
  }

  return children;
}

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/get-started" element={<UnifiedRegister />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/login" element={<Login />} />
        <Route path="/subscription-plans" element={<SubscriptionPlans />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedDashboardRoute>
              <Dashboard />
            </ProtectedDashboardRoute>
          }
        />

        {/* 🚀 Master Admin Panel Route */}
        <Route path="/admin" element={<><ClothingQuickLinks admin /><AdminPanel /></>} />
        <Route path="/super-admin" element={<><ClothingQuickLinks admin /><SuperAdmin /></>} />
        {/* Education Module Routes */}
<Route
  path="/education/register"
  element={<EducationRegister />}
/>

<Route
  path="/education/login"
  element={<EducationLogin />}
/>

<Route
  path="/education/dashboard"
  element={<EducationDashboard />}
/>
      </Routes>
    </Router>
  );
}

export default App;