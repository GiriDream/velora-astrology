import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles, Compass, Clock, CalendarRange, CheckSquare, Heart,
  Sun, Users, Bot, BookOpen, CalendarDays, LogOut, PlusCircle, RefreshCw, LayoutGrid, Pencil, Trash2, AlertTriangle, CheckCircle2, Shield, Orbit,
} from 'lucide-react';
import {
  apiFetch, clearStoredSession, getStoredSession, hasSessionHint, onSessionExpired, restoreSession,
} from './api/client';
import { IDLE_TIMEOUT_MINUTES, useIdleTimeout } from './hooks/useIdleTimeout';
import LandingPage from './components/LandingPage';
import AuthScreen from './components/AuthScreen';
import BirthDetailsForm from './components/BirthDetailsForm';
import VedicChart from './components/VedicChart';
import DashaPanel from './components/DashaPanel';
import YogasPanel from './components/YogasPanel';
import TimelineZonesPanel from './components/TimelineZonesPanel';
import PastAuditPanel from './components/PastAuditPanel';
import LifePillarsPanel from './components/LifePillarsPanel';
import HoroscopePanel from './components/HoroscopePanel';
import ForecastPanel from './components/ForecastPanel';
import VerifyScreen from './components/VerifyScreen';
import PanchangamPanel from './components/PanchangamPanel';
import MatchmakingPanel from './components/MatchmakingPanel';
import AiChatPanel from './components/AiChatPanel';
import ThemeToggle from './components/ThemeToggle';
import ConfirmDialog from './components/ConfirmDialog';
import AdminPanel from './components/AdminPanel';
import IdleWarningModal from './components/IdleWarningModal';
import LiveTransitsPanel from './components/LiveTransitsPanel';

const NAV_TABS = [
  { id: 'overview', label: 'Overview', icon: Compass },
  { id: 'dasha', label: 'Dasha & Bhukti', icon: Clock },
  { id: 'yogas', label: 'Yogas & Timing', icon: Sparkles },
  { id: 'timeline', label: 'Best Time Zones', icon: CalendarRange },
  { id: 'audit', label: 'Life Audit', icon: CheckSquare },
  { id: 'horoscope', label: 'Full Reading', icon: BookOpen },
  { id: 'forecast', label: 'Forecast', icon: CalendarDays },
  { id: 'transits', label: 'Live Transits', icon: Orbit },
  { id: 'pillars', label: 'Marriage & Career', icon: Heart },
  { id: 'panchangam', label: 'Panchangam', icon: Sun },
  { id: 'matchmaking', label: 'Matchmaking', icon: Users },
  { id: 'ai', label: 'AI Astrologer', icon: Bot },
];

export default function App() {
  const [user, setUser] = useState(() => getStoredSession().user);
  // True while we try to restore the session from the HttpOnly refresh cookie (avoids a landing-page flash).
  const [booting, setBooting] = useState(() => !getStoredSession().user && hasSessionHint());
  const [authMode, setAuthMode] = useState(null); // null -> LandingPage, 'login' | 'register' -> AuthScreen
  const [profiles, setProfiles] = useState([]);
  const [activeProfile, setActiveProfile] = useState(null);
  const [timeline, setTimeline] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [chartStyle, setChartStyle] = useState('south');
  const [divisionalTab, setDivisionalTab] = useState('D1');
  const [showNewForm, setShowNewForm] = useState(false);
  // False until the first load of the user's charts finishes, so returning users never see the birth form flash.
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [authBanner, setAuthBanner] = useState({ error: '', notice: '' });
  const [simParams, setSimParams] = useState({ asOf: new Date().toISOString().slice(0, 10), yearDays: 365.25 });
  const userRef = useRef(user);
  userRef.current = user;

  async function loadUserWorkspace() {
    setLoading(true);
    setWorkspaceError('');
    try {
      const list = await apiFetch('/kundli');
      const items = list.profiles || [];
      setProfiles(items);
      if (items.length > 0) {
        await selectProfile(items[0]._id);
      } else {
        setActiveProfile(null);
        setTimeline(null);
        setShowNewForm(true);
      }
    } catch (err) {
      setWorkspaceError(err.message || 'Could not load your charts.');
    } finally {
      setLoading(false);
      setWorkspaceReady(true);
    }
  }

  async function selectProfile(profileId, refresh = false) {
    setLoading(true);
    setWorkspaceError('');
    try {
      const [pRes, tRes] = await Promise.all([
        apiFetch(`/kundli/${profileId}`),
        apiFetch(`/predictions/${profileId}${refresh ? '?refresh=true' : ''}`),
      ]);
      const prof = tRes.yogas ? { ...pRes.profile, yogas: tRes.yogas } : pRes.profile;
      setActiveProfile(prof);
      setTimeline(tRes.timeline);
      setShowNewForm(false);
      setEditing(false);
    } catch (err) {
      setWorkspaceError(err.message || 'Could not open this chart.');
    } finally {
      setLoading(false);
    }
  }

  function handleSaved(data) {
    const { profile, timeline: tl, birthChanged } = data;
    if (editing) {
      setProfiles((prev) => prev.map((p) => (p._id === profile._id ? profile : p)));
      setNotice(
        birthChanged
          ? 'Chart updated and recalculated. Life Audit answers and chat history were reset for the new birth data.'
          : 'Chart updated and predictions refreshed.'
      );
    } else {
      setProfiles((prev) => [profile, ...prev]);
      setNotice('Chart created.');
    }
    setActiveProfile(profile);
    setTimeline(tl);
    setShowNewForm(false);
    setEditing(false);
    setWorkspaceError('');
  }

  async function handleDeleteChart() {
    if (!activeProfile?._id) return;
    setDeleting(true);
    try {
      await apiFetch(`/kundli/${activeProfile._id}`, { method: 'DELETE' });
      setConfirmDelete(false);
      setNotice('Chart deleted.');
      setActiveProfile(null);
      setTimeline(null);
      setActiveTab('overview');
      await loadUserWorkspace();
    } catch (err) {
      setConfirmDelete(false);
      setWorkspaceError(err.message || 'Could not delete this chart.');
    } finally {
      setDeleting(false);
    }
  }

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  async function handleSimulateDasha(asOf, yearDays) {
    if (!activeProfile?._id) return;
    setSimParams({ asOf, yearDays });
    setLoading(true);
    try {
      const tRes = await apiFetch(
        `/predictions/${activeProfile._id}?asOf=${encodeURIComponent(asOf)}&yearDays=${encodeURIComponent(yearDays)}`
      );
      setTimeline(tRes.timeline);
      setActiveProfile((prev) => ({
        ...prev,
        ...(tRes.yogas ? { yogas: tRes.yogas } : {}),
        ...(tRes.dashaTimeline ? { dashaTimeline: tRes.dashaTimeline } : {}),
      }));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Charts are only loaded once the account is verified (email or mobile one-time code).
    if (user?.verified) loadUserWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const performLogout = useCallback(({
    skipServerLogout = false,
    nextAuthMode = null,
    error = '',
    notice: logoutNotice = '',
  } = {}) => {
    if (!skipServerLogout) {
      // The refresh token is an HttpOnly cookie: the server revokes it and clears the cookie.
      apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    }
    clearStoredSession();
    userRef.current = null;
    setUser(null);
    setBooting(false);
    setAuthMode(nextAuthMode);
    setAuthBanner({ error, notice: logoutNotice });
    setActiveProfile(null);
    setTimeline(null);
    setProfiles([]);
    setShowNewForm(false);
    setEditing(false);
    setConfirmDelete(false);
    setWorkspaceReady(false);
    setWorkspaceError('');
    setShowAdmin(false);
  }, []);

  const handleLogout = useCallback(() => {
    performLogout();
  }, [performLogout]);

  const handleIdleTimeout = useCallback(() => {
    performLogout({
      nextAuthMode: 'login',
      notice: `Signed out automatically after ${IDLE_TIMEOUT_MINUTES} minutes of inactivity.`,
    });
  }, [performLogout]);

  const handleExternalLogout = useCallback(() => {
    performLogout({
      skipServerLogout: true,
      nextAuthMode: 'login',
      notice: 'You were signed out in another browser tab.',
    });
  }, [performLogout]);

  const {
    warningOpen, remainingSeconds, staySignedIn, idleMinutes,
  } = useIdleTimeout({
    enabled: Boolean(user),
    onTimeout: handleIdleTimeout,
    onExternalLogout: handleExternalLogout,
  });

  useEffect(() => onSessionExpired(({ code, message }) => {
    if (!userRef.current && code !== 'ACCOUNT_BLOCKED') return;
    performLogout({
      skipServerLogout: true,
      nextAuthMode: 'login',
      error: message || 'Your session has expired or been revoked. Please sign in again.',
    });
  }), [performLogout]);

  useEffect(() => {
    if (!booting) return undefined;
    let active = true;
    restoreSession().then((restored) => {
      if (!active) return;
      if (restored) setUser(restored);
      setBooting(false);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (booting) return null;

  if (!user) {
    if (!authMode) {
      return (
        <LandingPage
          onGetStarted={() => { setAuthBanner({ error: '', notice: '' }); setAuthMode('register'); }}
          onSignIn={() => { setAuthBanner({ error: '', notice: '' }); setAuthMode('login'); }}
        />
      );
    }
    return (
      <AuthScreen
        initialMode={authMode}
        initialError={authBanner.error}
        initialNotice={authBanner.notice}
        onBack={() => { setAuthBanner({ error: '', notice: '' }); setAuthMode(null); }}
        onAuthSuccess={(u) => { setAuthBanner({ error: '', notice: '' }); setUser(u); }}
      />
    );
  }

  const idleModal = (
    <IdleWarningModal
      open={warningOpen}
      remainingSeconds={remainingSeconds}
      idleMinutes={idleMinutes}
      onStaySignedIn={staySignedIn}
      onSignOutNow={handleLogout}
    />
  );

  // At least one of email / mobile must be confirmed with a one-time code before the app opens.
  if (!user.verified) {
    return (
      <>
        <VerifyScreen
          user={user}
          channels={getStoredSession().otpChannels}
          onVerified={(u) => setUser(u)}
          onLogout={handleLogout}
        />
        {idleModal}
      </>
    );
  }

  const displayedChart = divisionalTab === 'D1'
    ? activeProfile?.d1
    : divisionalTab === 'D9'
      ? activeProfile?.d9
      : activeProfile?.d10;

  return (
    <div className="min-h-screen text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/60 bg-cosmos-950/60 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="icon-tile !h-9 !w-9 shrink-0"><Sparkles className="w-[18px] h-[18px]" /></span>
            <div className="hidden sm:block min-w-0">
              <div className="font-display text-lg font-semibold text-slate-100 leading-tight">Velora Astrology</div>
              <div className="hidden sm:block text-xs text-slate-400 leading-tight">Lahiri sidereal, D1 D9 D10 and event timing</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {profiles.length > 0 && (
              <select
                value={activeProfile?._id || ''}
                onChange={(e) => selectProfile(e.target.value)}
                aria-label="Active chart"
                className="max-w-[10.5rem] sm:max-w-none px-3 py-2 rounded-xl bg-cosmos-900/60 border border-slate-700/70 text-xs font-medium text-slate-100 focus:outline-none focus:border-amber-400"
              >
                {profiles.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.birthInput?.name} ({p.d1?.lagna?.signName} Lagna)
                  </option>
                ))}
              </select>
            )}
            {activeProfile && !showNewForm && !editing && (
              <>
                <button
                  onClick={() => setEditing(true)}
                  aria-label="Edit birth details"
                  title="Edit birth details"
                  className="hidden md:inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700/70 bg-cosmos-900/60 px-2.5 text-xs font-medium text-slate-300 hover:text-amber-300 hover:border-amber-400/60"
                >
                  <Pencil className="w-3.5 h-3.5" /> <span className="hidden lg:inline">Edit</span>
                </button>
                <button
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Delete this chart"
                  title="Delete this chart"
                  className="hidden md:inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700/70 bg-cosmos-900/60 px-2.5 text-xs font-medium text-slate-300 hover:text-rose-300 hover:border-rose-400/60"
                >
                  <Trash2 className="w-3.5 h-3.5" /> <span className="hidden lg:inline">Delete</span>
                </button>
              </>
            )}
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => setShowAdmin((s) => !s)}
                aria-pressed={showAdmin}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                  showAdmin
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700/70 bg-cosmos-900/60 text-slate-300 hover:text-amber-300 hover:border-amber-400/60'
                }`}
              >
                <Shield className="w-3.5 h-3.5" /> <span className="hidden sm:inline">{showAdmin ? 'Dashboard' : 'Admin'}</span>
              </button>
            )}
            <button onClick={() => { setShowAdmin(false); setEditing(false); setShowNewForm(true); }} className="btn-primary !py-2 !px-3.5 !text-xs">
              <PlusCircle className="w-3.5 h-3.5" /> <span className="hidden sm:inline">New chart</span>
            </button>
            <ThemeToggle />
            <button
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700/70 bg-cosmos-900/60 px-3 text-xs font-medium text-slate-300 hover:text-rose-300 hover:border-rose-400/50"
            >
              <LogOut className="w-3.5 h-3.5" /> <span className="hidden md:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 space-y-6">
        {workspaceError && (
          <div role="alert" className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 text-sm flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {workspaceError}
            </span>
            <button onClick={loadUserWorkspace} className="btn-ghost !py-1.5 !px-3 !text-xs">Try again</button>
          </div>
        )}
        {notice && (
          <div role="status" className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
          </div>
        )}

        {showAdmin && user?.role === 'admin' ? (
          <AdminPanel currentUser={user} />
        ) : !workspaceReady ? (
          <div role="status" className="glass-card p-8 text-sm text-slate-300 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-amber-300" /> Loading your charts...
          </div>
        ) : showNewForm || editing || !activeProfile ? (
          <BirthDetailsForm
            key={editing ? `edit-${activeProfile?._id}` : 'new'}
            initialProfile={editing ? activeProfile : null}
            onSaved={handleSaved}
            onCancel={(editing || (showNewForm && activeProfile)) ? () => { setEditing(false); setShowNewForm(false); } : null}
          />
        ) : (
          <>
            {/* Active chart toolbar: always visible, with text labels */}
            <section
              aria-label="Active chart"
              className="glass-card px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="font-display text-lg font-semibold text-slate-100 truncate">
                  {activeProfile.birthInput?.name}
                </div>
                <div className="text-xs text-slate-400">
                  {activeProfile.d1?.lagna?.signName} Lagna, born {activeProfile.birthInput?.dateLocal} at{' '}
                  {String(activeProfile.birthInput?.timeLocal || '').slice(0, 5)}, {activeProfile.birthInput?.placeName}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="btn-ghost !py-2 !px-3.5 !text-xs"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit details
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold text-rose-300 border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete chart
                </button>
              </div>
            </section>

            {/* Navigation Tabs */}
            <nav
              aria-label="Dashboard sections"
              className="flex flex-wrap gap-1 p-1.5 rounded-2xl bg-cosmos-900/50 border border-slate-800/70 backdrop-blur-xl"
            >
              {NAV_TABS.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`shrink-0 px-3 py-2 rounded-xl text-[13px] font-semibold flex items-center gap-1.5 ${
                      active
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-cosmos-950 shadow-lg shadow-amber-500/25'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-cosmos-800/70'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {t.label}
                  </button>
                );
              })}
            </nav>

            {loading && (
              <div role="status" className="text-xs text-amber-300 flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Updating planetary positions and predictions...
              </div>
            )}

            {/* Tab Views */}
            <div key={activeTab} className="animate-rise space-y-6">
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Identity & Live Dasha/Gochara Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="glass-card p-5">
                    <div className="card-label">Lagna and Moon sign</div>
                    <div className="font-display text-3xl font-semibold text-slate-100 mt-2 leading-none">
                      {activeProfile.d1.lagna.signName}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">Ascendant (Lagna)</div>
                    <div className="mt-3 pt-3 border-t border-slate-800/70 text-sm text-slate-200 space-y-0.5">
                      <div>Moon in <strong className="text-amber-300">{activeProfile.d1.rasi.signName}</strong></div>
                      <div className="text-xs text-slate-400">
                        {activeProfile.d1.nakshatra.name}, pada {activeProfile.d1.nakshatra.pada}
                      </div>
                    </div>
                  </div>

                  <div className="glass-card p-5">
                    <div className="flex items-center justify-between">
                      <div className="card-label">Running Dasha and Bhukti</div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('dasha')}
                        className="text-xs font-medium text-amber-300 hover:underline"
                      >
                        Details &rarr;
                      </button>
                    </div>
                    <div className="font-display text-3xl font-semibold text-slate-100 mt-2 leading-none">
                      {timeline?.currentDasha?.mahadasha?.lord || '—'}
                      <span className="text-amber-400 mx-1.5">&rsaquo;</span>
                      {timeline?.currentDasha?.antardasha?.lord || '—'}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">Mahadasha and Antardasha</div>
                    <div className="mt-3 pt-3 border-t border-slate-800/70 text-xs text-slate-300 space-y-1">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Dasha</span>
                        <span>{timeline?.currentDasha?.mahadasha?.rangeLabel || '—'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Bhukti</span>
                        <span>{timeline?.currentDasha?.antardasha?.rangeLabel || '—'}</span>
                      </div>
                      {timeline?.currentDasha?.pratyantardasha && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-400">Pratyantar {timeline.currentDasha.pratyantardasha.lord}</span>
                          <span>{timeline.currentDasha.pratyantardasha.rangeLabel}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="glass-card p-5">
                    <div className="flex items-center justify-between">
                      <div className="card-label">Live Gochara (transits)</div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('transits')}
                        className="text-xs font-medium text-amber-300 hover:underline"
                      >
                        Details &rarr;
                      </button>
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {['Saturn', 'Jupiter'].map((pl) => (
                        <div key={pl} className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-slate-100">{pl}</div>
                            <div className="text-xs text-slate-400">
                              {timeline?.currentGochara?.planets?.[pl]?.signName || '—'}
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs font-semibold text-amber-300">
                            House {timeline?.currentGochara?.planets?.[pl]?.houseFromMoon ?? '—'} from Moon
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="glass-card p-5">
                    <div className="card-label">Transit phase alerts</div>
                    {timeline?.currentGochara?.specialPhases?.length ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {timeline.currentGochara.specialPhases.map((p) => (
                          <span key={p.name} className="px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300">
                            {p.name}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-3 flex items-start gap-2.5">
                        <span className="mt-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_12px_rgb(52_211_153/.8)]" />
                        <div>
                          <div className="text-sm font-semibold text-emerald-300">All clear</div>
                          <div className="text-xs text-slate-400 mt-0.5">No Sade Sati or Ashtama Sani right now.</div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Kundli Chart Viewer + Shadbala Table */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 glass-card p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-1 p-1 rounded-xl bg-cosmos-950/70 border border-slate-800/80 text-xs">
                        {['D1', 'D9', 'D10'].map((d) => (
                          <button
                            key={d}
                            onClick={() => setDivisionalTab(d)}
                            className={`px-3 py-1 rounded-lg font-semibold ${
                              divisionalTab === d ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-cosmos-950 shadow' : 'text-slate-400 hover:text-slate-100'
                            }`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                      <button
                        onClick={() => setChartStyle((s) => (s === 'south' ? 'north' : 'south'))}
                        className="px-3 py-1.5 rounded-xl bg-cosmos-950/70 border border-slate-700/80 hover:border-amber-400/60 text-xs font-medium text-amber-300 flex items-center gap-1.5"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        {chartStyle === 'south' ? 'South Indian' : 'North Indian'}
                      </button>
                    </div>

                    <VedicChart
                      chart={displayedChart}
                      style={chartStyle}
                      title={divisionalTab === 'D1' ? 'D1 Rasi' : divisionalTab === 'D9' ? 'D9 Navamsa' : 'D10 Dasamsa'}
                    />
                  </div>

                  <div className="lg:col-span-7 glass-card p-5 space-y-3 overflow-x-auto">
                    <h3 className="text-sm font-bold text-amber-300">Planetary Positions, Dignity &amp; Shadbala</h3>
                    <table className="w-full text-left text-xs">
                      <thead className="text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-2 pr-3">Planet</th>
                          <th className="py-2 pr-3">Sign &amp; Deg</th>
                          <th className="py-2 pr-3">House</th>
                          <th className="py-2 pr-3">Nakshatra</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2">Shadbala</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {Object.values(activeProfile.d1.planets || {}).map((p) => {
                          const sb = activeProfile.shadbala?.planets?.[p.name];
                          return (
                            <tr key={p.name}>
                              <td className="py-2 pr-3 font-semibold text-slate-100">
                                {p.name} {p.retrograde ? '(R)' : ''}
                              </td>
                              <td className="py-2 pr-3 text-slate-300">
                                {p.signName} {p.degree}°
                              </td>
                              <td className="py-2 pr-3 text-slate-300">H{p.house}</td>
                              <td className="py-2 pr-3 text-slate-400">
                                {p.nakshatra?.name} P{p.nakshatra?.pada}
                              </td>
                              <td className="py-2 pr-3 capitalize">
                                <span
                                  className={
                                    p.dignity === 'exalted'
                                      ? 'text-emerald-300 font-semibold'
                                      : p.dignity === 'debilitated'
                                        ? 'text-rose-300 font-semibold'
                                        : 'text-slate-300'
                                  }
                                >
                                  {p.dignity}{p.combust ? ' • Combust' : ''}
                                </span>
                              </td>
                              <td className="py-2">
                                {sb ? (
                                  <span className={sb.isStrong ? 'text-emerald-300' : 'text-amber-300'}>
                                    {sb.rupa} R ({sb.ratio}x)
                                  </span>
                                ) : (
                                  <span className="text-slate-500">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Structured AI Interpretation Summary */}
                {timeline?.aiInterpretation?.structured && (
                  <div className="glass-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-amber-300">
                        Structured Interpretation ({timeline.aiInterpretation.provider})
                      </h3>
                      <button
                        onClick={() => selectProfile(activeProfile._id, true)}
                        className="text-xs text-slate-400 hover:text-amber-300 flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" /> Refresh Live Transits
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300">
                      <div className="p-3.5 rounded-xl bg-cosmos-950/50 border border-slate-800/70">
                        <div className="font-semibold text-amber-300 mb-1">Current Dasha-Bhukti</div>
                        <p>{timeline.aiInterpretation.structured.currentDasha}</p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-cosmos-950/50 border border-slate-800/70">
                        <div className="font-semibold text-amber-300 mb-1">Gochara Transits</div>
                        <p>{timeline.aiInterpretation.structured.gochara}</p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-cosmos-950/50 border border-slate-800/70">
                        <div className="font-semibold text-amber-300 mb-1">Active &amp; Upcoming Yogas</div>
                        <p>{timeline.aiInterpretation.structured.activeAndUpcomingYogas}</p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-cosmos-950/50 border border-slate-800/70">
                        <div className="font-semibold text-amber-300 mb-1">Best Time Windows</div>
                        <p>{timeline.aiInterpretation.structured.bestTimeWindows}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'dasha' && (
              <DashaPanel
                currentDasha={timeline?.currentDasha}
                dashaTimeline={activeProfile.dashaTimeline}
                rasiName={activeProfile.d1.rasi.signName}
                lagnaName={activeProfile.d1.lagna.signName}
                asOfDate={simParams.asOf}
                yearDays={simParams.yearDays}
                onSimulate={handleSimulateDasha}
              />
            )}
            {activeTab === 'yogas' && <YogasPanel yogas={activeProfile.yogas} />}
            {activeTab === 'timeline' && <TimelineZonesPanel futureTimeline={timeline?.futureTimeline} />}
            {activeTab === 'audit' && <PastAuditPanel profileId={activeProfile._id} pastAudit={timeline?.pastAudit} />}
            {activeTab === 'horoscope' && <HoroscopePanel key={activeProfile._id} profileId={activeProfile._id} />}
            {activeTab === 'forecast' && <ForecastPanel key={activeProfile._id} profileId={activeProfile._id} />}
            {activeTab === 'transits' && <LiveTransitsPanel key={activeProfile._id} profileId={activeProfile._id} />}
            {activeTab === 'pillars' && <LifePillarsPanel lifePillars={timeline?.lifePillars} />}
            {activeTab === 'panchangam' && <PanchangamPanel profile={activeProfile} />}
            {activeTab === 'matchmaking' && <MatchmakingPanel profile={activeProfile} />}
            {activeTab === 'ai' && <AiChatPanel profileId={activeProfile._id} />}
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-slate-800/60 py-5 text-center text-xs text-slate-500">
        Velora Astrology &middot; Crafted by Giri &middot; Deterministic Lahiri Sidereal Engine (D1/D9/D10, Shadbala, Yogas &amp; Vimshottari Dasha)
      </footer>

      <ConfirmDialog
        open={confirmDelete}
        danger
        busy={deleting}
        title="Delete this chart?"
        confirmLabel="Delete chart"
        onConfirm={handleDeleteChart}
        onCancel={() => setConfirmDelete(false)}
      >
        <p>
          <strong className="text-slate-100">{activeProfile?.birthInput?.name}</strong>
          {activeProfile?.birthInput?.dateLocal ? ` (born ${activeProfile.birthInput.dateLocal})` : ''} will be removed
          together with its predictions, Life Audit answers and AI chat history.
        </p>
        <p className="mt-2 text-slate-400">This cannot be undone. You can always create the chart again.</p>
      </ConfirmDialog>
      {idleModal}
    </div>
  );
}
