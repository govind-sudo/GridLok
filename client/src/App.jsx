import { MotionConfig } from 'framer-motion';
import { AlertTriangle, MailCheck } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import api from './api/axios';
import { socket } from './api/socket';
import AdminRoute from './components/AdminRoute';
import Footer from './components/Footer';
import Navbar from './components/Navbar';
import OnboardingFlow from './components/OnboardingFlow';
import ProtectedRoute from './components/ProtectedRoute';
import ReportModal from './components/ReportModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import Home from './pages/Home';
import Login from './pages/Login';

// Code-split heavy routes (Monaco editor, Admin console, Leaderboard charts, Legal pages)
const Admin = lazy(() => import('./pages/Admin'));
const Challenge = lazy(() => import('./pages/Challenge'));
const Daily = lazy(() => import('./pages/Daily'));
const DailyLeaderboard = lazy(() => import('./pages/DailyLeaderboard'));
const DesignShowcase = lazy(() => import('./pages/DesignShowcase'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const Lobby = lazy(() => import('./pages/Lobby'));
const Match = lazy(() => import('./pages/Match'));
const Practice = lazy(() => import('./pages/Practice'));
const ProblemSet = lazy(() => import('./pages/ProblemSet'));
const Profile = lazy(() => import('./pages/Profile'));
const PublicProfile = lazy(() => import('./pages/PublicProfile'));
const Settings = lazy(() => import('./pages/Settings'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const TermsPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.TermsPage })));
const PrivacyPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPage })));
const FairPlayPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.FairPlayPage })));
const ContactPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.ContactPage })));

function RouteFallback() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="h-48 animate-pulse rounded-xl border border-white/10 bg-surface" />
    </div>
  );
}

function AppShell() {
  const { user, isAuthenticated, loading } = useAuth();
  const { pushToast } = useToast();
  const [systemStatus, setSystemStatus] = useState(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);

  useEffect(() => {
    api
      .get('/system/status')
      .then((res) => setSystemStatus(res.data))
      .catch(() => {});

    const onSystemStatus = (next) => setSystemStatus(next);
    const onSessionReplaced = (payload) => {
      pushToast({
        type: 'warning',
        title: 'Session Replaced',
        message: payload?.message || 'Opened GridLok in another tab.',
      });
    };

    socket.on('system:status', onSystemStatus);
    socket.on('session:replaced', onSessionReplaced);
    return () => {
      socket.off('system:status', onSystemStatus);
      socket.off('session:replaced', onSessionReplaced);
    };
  }, [pushToast]);

  const handleResendVerification = async () => {
    setResendingVerify(true);
    try {
      const { data } = await api.post('/auth/resend-verification');
      pushToast({ type: 'success', title: 'Verification Sent', message: data.message });
    } catch (err) {
      pushToast({
        type: 'danger',
        title: 'Unable to Resend',
        message: err.response?.data?.message || 'Try again later.',
      });
    } finally {
      setResendingVerify(false);
    }
  };

  const showOnboarding =
    !loading &&
    isAuthenticated &&
    user?.onboardingCompleted === false &&
    !onboardingDismissed;

  const showVerifyBanner =
    !loading &&
    isAuthenticated &&
    user &&
    user.emailVerified === false;

  const ann = systemStatus?.announcement;
  const annStyles = {
    info: 'border-cyan-400/40 bg-cyan-500/10 text-cyan-200',
    warning: 'border-amber-400/40 bg-amber-500/10 text-amber-200',
    danger: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
    success: 'border-neon-green/40 bg-neon-green/10 text-neon-green',
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-obsidian bg-cyber-grid pb-16 text-zinc-100 md:pb-0">
      <div className="pointer-events-none fixed inset-0 bg-esports-particles opacity-70" />
      <div className="relative z-10 flex flex-1 flex-col">
        <Navbar onOpenFeedback={() => setFeedbackOpen(true)} />

        {systemStatus?.maintenanceMode && (
          <div className="border-b border-rose-500/40 bg-rose-500/15 px-4 py-2 text-center font-mono text-xs text-rose-200">
            <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5" />
            {systemStatus.maintenanceMessage || 'Maintenance mode enabled — new ranked queues are temporarily paused.'}
          </div>
        )}

        {systemStatus?.judgeCircuitOpen && !systemStatus?.maintenanceMode && (
          <div className="border-b border-amber-400/40 bg-amber-500/15 px-4 py-2 text-center font-mono text-xs text-amber-200">
            <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5" />
            Judge system is recovering from high load — new ranked matches are paused temporarily (active impacted matches are voided with no Elo penalty).
          </div>
        )}

        {ann?.enabled && ann.message && (
          <div className={`border-b px-4 py-2 text-center font-mono text-xs ${annStyles[ann.variant] || annStyles.info}`}>
            {ann.message}
          </div>
        )}

        {showVerifyBanner && (
          <div className="border-b border-amber-400/30 bg-amber-500/10 px-4 py-2 text-center font-mono text-xs text-amber-200">
            <MailCheck className="mr-1.5 inline h-3.5 w-3.5" />
            Ranked matchmaking & Daily Leaderboards are locked until you verify your email to keep Elo fair (Practice remains open).{' '}
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={resendingVerify}
              className="ml-2 font-bold text-white underline hover:text-neon-green disabled:opacity-50"
            >
              {resendingVerify ? 'Sending...' : 'Resend verification email'}
            </button>
          </div>
        )}

        <main className="flex-1">
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login initialMode="login" />} />
              <Route path="/signup" element={<Login initialMode="signup" />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/fair-play" element={<FairPlayPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/leaderboard" element={<Leaderboard />} />
              <Route path="/daily/leaderboard" element={<DailyLeaderboard />} />
              <Route path="/ranks" element={<DesignShowcase />} />
              <Route path="/u/:username" element={<PublicProfile />} />
              <Route
                path="/daily"
                element={
                  <ProtectedRoute>
                    <Daily />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/daily/:dateKey"
                element={
                  <ProtectedRoute>
                    <Daily />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lobby"
                element={
                  <ProtectedRoute>
                    <Lobby />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/practice"
                element={
                  <ProtectedRoute>
                    <ProblemSet />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/practice/:slug"
                element={
                  <ProtectedRoute>
                    <Practice />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/match"
                element={
                  <ProtectedRoute>
                    <Match />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/match/:matchId"
                element={
                  <ProtectedRoute>
                    <Match />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/challenge/:code"
                element={
                  <ProtectedRoute>
                    <Challenge />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <Profile />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <Settings />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <Admin />
                  </AdminRoute>
                }
              />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </div>

      {showOnboarding && <OnboardingFlow onClose={() => setOnboardingDismissed(true)} />}
      <ReportModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        type="feedback"
      />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <AppShell />
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
