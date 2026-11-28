import { App as CapacitorApp } from '@capacitor/app';
import { iosPurchasesEnabled, syncApplePurchases } from './services/applePurchase';
/** @license SPDX-License-Identifier: Apache-2.0 */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Layout, type AppTab } from './components/Layout';
import { Brand } from './components/Brand';
import { FocusTimer } from './components/FocusTimer';
import { Dashboard } from './components/Dashboard';
import { Onboarding } from './components/Onboarding';
import { Auth } from './components/Auth';
import { Account } from './components/Account';
import { AppleSubscription } from './components/AppleSubscription';
import { Paywall } from './components/Paywall';
import { usePremiumAccess } from './hooks/usePremiumAccess';
import { accountAction } from './services/account';
import { useFocusCloud } from './hooks/useFocusCloud';
import { useFocusSession } from './hooks/useFocusSession';
import { useWorkspace } from './hooks/useWorkspace';
import { useSupabaseSession } from './hooks/useSupabaseSession';
import type { CompletedFocusSession } from './lib/focusSession';
import { isNativeApp } from './lib/nativeShell';
import { readBoolean, writeBoolean } from './lib/localStore';
import { focusStorageKey } from './lib/focusSession';
import { getSupabaseClient } from './lib/supabaseClient';
import { hasLegacyGuestDraft, restoreLegacyGuestDraft, workspaceKey } from './lib/workspaceStore';
import { premiumWorkspaceKey } from './lib/premiumWorkspace';
import { useAppPath } from './hooks/useAppPath';
import { LEGAL_ROUTES } from './lib/brand';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { SupportPage } from './pages/SupportPage';
import { DeleteAccountPage } from './pages/DeleteAccountPage';
import { applyAndSaveFocusSession } from './lib/gamificationStore';

const PremiumTools = lazy(() => import('./components/PremiumTools'));
const GUEST_MODE_KEY = 'focus_guest_mode_v2';
const promptedKey = (owner: string) => `focus_paywall_prompted_v2:${encodeURIComponent(owner)}`;

export default function App() {
  const { ready: sessionReady, user: cloudUser, configured: supabaseConfigured, signOut } = useSupabaseSession();
  const workspace = useWorkspace(cloudUser, sessionReady);
  const { owner, data } = workspace;
  const path = useAppPath();
  const latestOwner = useRef(owner);
  latestOwner.current = owner;
  const [guestEnabled, setGuestEnabled] = useState(() => readBoolean(GUEST_MODE_KEY));
  const [activeTab, setActiveTab] = useState<AppTab>(() => new URLSearchParams(window.location.search).get('tab') === 'account' ? 'account' : 'dashboard');
  const [showPaywall, setShowPaywall] = useState(false);
  const resumeUpgrade = useRef(false);
  const [pendingPaywall, setPendingPaywall] = useState(false);
  const [prompted, setPrompted] = useState({ owner: '', value: false });
  const [billingRefreshToken, setBillingRefreshToken] = useState(0);
  const [awaitingCheckout, setAwaitingCheckout] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [billingActionError, setBillingActionError] = useState('');
  const [legacyDismissed, setLegacyDismissed] = useState(false);
  const [mascotCelebrate, setMascotCelebrate] = useState(false);
  const nativeApp = isNativeApp();
  const isGuest = !cloudUser;
  const authenticated = Boolean(cloudUser) || guestEnabled;
  // No legacy local flag or client-writable profile field can grant Premium.
  const applePurchases = iosPurchasesEnabled();
  const userId = cloudUser?.id;
  const hasPromptedPaywall = prompted.owner === owner && prompted.value;
  const userEmail = cloudUser?.email?.trim().toLowerCase() || '';
  const isPremium = usePremiumAccess(cloudUser ? owner : null, userEmail, sessionReady, billingRefreshToken, awaitingCheckout);
  const visibleTab = activeTab === 'premium' && !isPremium ? 'dashboard' : activeTab;

  useEffect(() => {
    if (isPremium) setShowPaywall(false);
  }, [isPremium]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const refreshPremium = () => {
      if (!cancelled) setBillingRefreshToken((value) => value + 1);
    };
    const onReturn = () => {
      refreshPremium();
      if (applePurchases) void syncApplePurchases(userId).then((synced) => {
        if (synced) refreshPremium();
      }).catch(() => undefined);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') onReturn(); };
    const listener = nativeApp ? CapacitorApp.addListener('appStateChange', ({ isActive }) => { if (isActive) onReturn(); }) : null;
    document.addEventListener('visibilitychange', onVisible);
    if (applePurchases) onReturn();
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void listener?.then(handle => handle.remove()).catch(() => undefined);
    };
  }, [userId, nativeApp, applePurchases]);

  useEffect(() => {
    setActiveTab(new URLSearchParams(window.location.search).get('tab') === 'account' ? 'account' : 'dashboard');
    setMascotCelebrate(false);
    setShowPaywall(Boolean(cloudUser) && resumeUpgrade.current);
    if (cloudUser) resumeUpgrade.current = false;
    setPendingPaywall(false);
    setPrompted({ owner, value: readBoolean(promptedKey(owner)) });
    setSignOutError(false);
    if (cloudUser) {
      setGuestEnabled(false);
      writeBoolean(GUEST_MODE_KEY, false);
    }
  }, [owner]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('billing') !== 'success') return;
    setAwaitingCheckout(true);
    setBillingRefreshToken((value) => value + 1);
    const next = new URL(window.location.href);
    next.searchParams.delete('billing');
    window.history.replaceState({}, '', `${next.pathname}${next.search}${next.hash}`);
  }, []);

  const handleSessionComplete = (session: CompletedFocusSession) => {
    const nextStreak = data.streak + (session.fullBlock ? 1 : 0);
    workspace.update({ streak: nextStreak });
    if (owner) {
      try {
        const outcome = applyAndSaveFocusSession(owner, session);
        // Celebrate only after a kept day or level-up (this handler returns the user to the dashboard).
        if (outcome.firstKeptToday || outcome.levelUp) setMascotCelebrate(true);
      } catch { /* gamification must not block session completion */ }
    }
    setActiveTab('dashboard');
    setPendingPaywall(!nativeApp || applePurchases);
  };
  const focus = useFocusSession(sessionReady && authenticated && workspace.phase === 'ready' ? owner : null, handleSessionComplete);
  const cloudSync = useFocusCloud(cloudUser && workspace.phase === 'ready' ? cloudUser.id : null, owner, focus);

  const handleSignOut = async () => {
    setSignOutError(false);
    await focus.pause();
    // Do not fall back into a former guest session on an auth-state event.
    writeBoolean(GUEST_MODE_KEY, false);
    setGuestEnabled(false);
    try {
      await signOut();
      setShowPaywall(false);
      setPendingPaywall(false);
    } catch { setSignOutError(true); }
  };
  const handleAccountDeleted = async () => {
    if (latestOwner.current !== owner || !cloudUser) return;
    await focus.pause();
    const clearDeletedAccount = () => {
      for (const key of [workspaceKey(owner), focusStorageKey(owner), promptedKey(owner), premiumWorkspaceKey(owner)]) {
        try { localStorage.removeItem(key); } catch { /* server deletion has already completed */ }
      }
    };
    clearDeletedAccount();
    writeBoolean(GUEST_MODE_KEY, false);
    setGuestEnabled(false);
    try { await getSupabaseClient()?.auth.signOut({ scope: 'local' }); }
    finally { clearDeletedAccount(); }
  };
  const handleGuestLogin = () => { writeBoolean(GUEST_MODE_KEY, true); setGuestEnabled(true); };
  const setMission = (current_mission: string) => workspace.update({ current_mission });
  const openFocus = (mission: string) => { setMission(mission); setMascotCelebrate(false); setActiveTab('timer'); };
  const openPaywall = () => {
    if (nativeApp && !applePurchases) return;
    setPendingPaywall(false);
    setShowPaywall(true);
    setPrompted({ owner, value: true });
    writeBoolean(promptedKey(owner), true);
  };
  const handleSaveReview = (note: string) => {
    workspace.update({ last_review: note.trim() });
    if (pendingPaywall && !isPremium && !hasPromptedPaywall) openPaywall();
    setPendingPaywall(false);
  };
  const handleUpgradeNow = async () => {
    setBillingActionError('');
    if (!cloudUser) {
      resumeUpgrade.current = true;
      writeBoolean(GUEST_MODE_KEY, false); setGuestEnabled(false); setShowPaywall(false);
      return;
    }
    if (nativeApp) return;
    const checkoutOwner = owner;
    try {
      const result = await accountAction<{ url?: string; alreadyActive?: true }>('checkout');
      if (latestOwner.current !== checkoutOwner) return;
      if (result.alreadyActive) {
        setShowPaywall(false);
        setBillingRefreshToken((value) => value + 1);
      } else if (result.url?.startsWith('https://checkout.stripe.com/')) {
        window.location.assign(result.url);
      } else {
        throw new Error('Checkout destination unavailable.');
      }
    } catch { if (latestOwner.current === checkoutOwner) setBillingActionError('Checkout is unavailable right now. Please try again later.'); }
  };

  // Public pages (store listing and Play deletion URL) never wait on sign-in.
  if (path === LEGAL_ROUTES.privacy) return <PrivacyPage />;
  if (path === LEGAL_ROUTES.terms) return <TermsPage />;
  if (path === LEGAL_ROUTES.support) return <SupportPage />;
  if (path === LEGAL_ROUTES.deleteAccount) return <DeleteAccountPage />;

  if (!sessionReady || workspace.phase === 'loading') return (
    <div className="min-h-screen bg-navy-dark text-white flex flex-col items-center justify-center gap-3 p-6">
      <h1 className="text-2xl font-semibold tracking-tight"><Brand /></h1>
      <p role="status">Restoring your workspace…</p>
    </div>
  );
  if (workspace.phase === 'error') return (
    <div className="min-h-screen bg-navy-dark text-white flex flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">Your account could not be loaded</h1>
      <p role="alert">We could not confirm your cloud profile. Local drafts have not been transferred or cleared.</p>
      <button className="gold-button" onClick={workspace.retry}>Try again</button>
      <button onClick={handleSignOut} className="rounded-xl border border-white/20 p-3">Sign out</button>
      {signOutError && <p role="alert">Sign out did not finish. Please try again.</p>}
    </div>
  );

  const legacyNotice = !cloudUser && !legacyDismissed && hasLegacyGuestDraft() ? (
    <aside className="border border-gold/30 bg-navy-medium p-4 text-sm text-white space-y-2">
      <p>A previous guest draft is kept on this device. Restore it only if it is yours. This replaces your current guest draft, never a signed-in account.</p>
      <button className="border border-gold/40 rounded-lg px-3 py-2 mr-3" onClick={() => {
        const draft = restoreLegacyGuestDraft();
        if (draft) workspace.update(draft);
        setLegacyDismissed(true);
      }}>Restore my previous guest draft</button>
      <button onClick={() => setLegacyDismissed(true)}>Not now</button>
    </aside>
  ) : null;
  if (!data.onboarding) return <>{legacyNotice}<Onboarding onComplete={(onboarding) => workspace.update({ onboarding })} /></>;
  if (!authenticated) return <>{legacyNotice}<Auth supabaseConfigured={supabaseConfigured} onGuestLogin={handleGuestLogin} /></>;
  if (showPaywall && !isPremium && (!nativeApp || applePurchases)) {
    return <>{billingActionError && <p role="alert" className="p-4 text-amber-200">{billingActionError}</p>}
      <Paywall
        onUpgradeNow={handleUpgradeNow}
        onNotNow={() => setShowPaywall(false)}
        requiresSignIn={!userId}
        appleCheckout={applePurchases && userId ? <AppleSubscription compact key={userId} accountId={userId} premium={false}
          onRefresh={() => setBillingRefreshToken((value) => value + 1)} /> : undefined}
      />
    </>;
  }

  return (
    <Layout activeTab={visibleTab} setActiveTab={setActiveTab} userLabel={isGuest ? 'Guest' : userEmail} isGuest={isGuest} onSignOut={handleSignOut}>
      {legacyNotice}
      {signOutError && <p role="alert" className="text-amber-300 p-3">Sign out did not finish. Your account is still open.</p>}
      {workspace.storageFailed && <p role="alert" className="text-amber-300 p-3">Device storage is unavailable. Unsynced changes may be lost if you close this page.</p>}
      {cloudSync.failed && <div role="status" className="text-amber-300 p-3">Cloud history could not finish syncing. Sessions saved on this device will retry.
        <button className="underline ml-2" onClick={cloudSync.retry}>Retry sync</button></div>}
      {visibleTab === 'dashboard' ? (
        <Dashboard key={owner}
          mission={data.current_mission} reviewNote={data.last_review}
          setMission={setMission}
          onMissionStart={openFocus}
          onSaveReview={handleSaveReview} onOpenPaywall={openPaywall} isPremium={isPremium}
          onOpenPremiumTools={() => setActiveTab('premium')}
          showPremiumOffer={!nativeApp || applePurchases} history={focus.history} activeSession={focus.session !== null}
          missionSaveStatus={workspace.statuses.current_mission} reviewSaveStatus={workspace.statuses.last_review}
          storageFailed={workspace.storageFailed} onRetrySave={workspace.retry}
          mascotState={mascotCelebrate ? 'celebrate' : 'idle'} onCelebrateEnd={() => setMascotCelebrate(false)}
        />
      ) : visibleTab === 'account' ? (
        <Account onRefreshPremium={() => setBillingRefreshToken((value) => value + 1)} key={owner} userId={cloudUser?.id} onDeleted={handleAccountDeleted} email={userEmail} guest={isGuest} premium={isPremium} workspace={data}
          history={focus.history} pending={focus.pendingCloud.length} syncing={cloudSync.syncing} failed={cloudSync.failed}
          onRetry={cloudSync.retry} onSignOut={handleSignOut} />
      ) : visibleTab === 'premium' && userId ? (
        <Suspense fallback={<p role="status">Opening Premium tools…</p>}>
          <PremiumTools key={owner} owner={owner} userId={userId} history={focus.history}
            back={() => setActiveTab('dashboard')} openFocus={openFocus} setMission={setMission} />
        </Suspense>
      ) : (
        <FocusTimer mission={focus.session?.mission || data.current_mission || null} streak={data.streak}
          timeLeft={focus.timeLeft} isActive={focus.isActive} hasSession={focus.session !== null}
          onStart={() => focus.start(data.current_mission)} onPause={focus.pause} onReset={focus.reset}
          onFinish={focus.finish} saveFailed={focus.saveFailed}
        />
      )}
    </Layout>
  );
}
