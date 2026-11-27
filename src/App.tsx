/** @license SPDX-License-Identifier: Apache-2.0 */
import { useEffect, useRef, useState } from 'react';
import { Layout } from './components/Layout';
import { FocusTimer } from './components/FocusTimer';
import { Dashboard } from './components/Dashboard';
import { Onboarding } from './components/Onboarding';
import { Auth } from './components/Auth';
import { Paywall } from './components/Paywall';
import { usePremiumAccess } from './hooks/usePremiumAccess';
import { recordFocusSession } from './services/cloudProfile';
import { useFocusSession } from './hooks/useFocusSession';
import { useWorkspace } from './hooks/useWorkspace';
import { useSupabaseSession } from './hooks/useSupabaseSession';
import type { CompletedFocusSession } from './lib/focusSession';
import { allowStripeCheckout, openStripeCheckout } from './lib/nativeShell';
import { readBoolean, writeBoolean } from './lib/localStore';
import { hasLegacyGuestDraft, restoreLegacyGuestDraft } from './lib/workspaceStore';
import { applyAndSaveFocusSession } from './lib/gamificationStore';

type TabId = 'dashboard' | 'timer';
const GUEST_MODE_KEY = 'focus_guest_mode_v2';
const promptedKey = (owner: string) => `focus_paywall_prompted_v2:${encodeURIComponent(owner)}`;

export default function App() {
  const { ready: sessionReady, user: cloudUser, configured: supabaseConfigured, signOut } = useSupabaseSession();
  const workspace = useWorkspace(cloudUser, sessionReady);
  const { owner, data } = workspace;
  const latestOwner = useRef(owner);
  latestOwner.current = owner;
  const [guestEnabled, setGuestEnabled] = useState(() => readBoolean(GUEST_MODE_KEY));
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [showPaywall, setShowPaywall] = useState(false);
  const [pendingPaywall, setPendingPaywall] = useState(false);
  const [prompted, setPrompted] = useState({ owner: '', value: false });
  const [billingRefreshToken, setBillingRefreshToken] = useState(0);
  const [awaitingCheckout, setAwaitingCheckout] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [sessionSync, setSessionSync] = useState<{ owner: string; failed: boolean }>({ owner: '', failed: false });
  const [legacyDismissed, setLegacyDismissed] = useState(false);
  const [mascotCelebrate, setMascotCelebrate] = useState(false);
  const stripeCheckoutAllowed = allowStripeCheckout();
  const isGuest = !cloudUser;
  const authenticated = Boolean(cloudUser) || guestEnabled;
  // No legacy local flag or client-writable profile field can grant Premium.
  const hasPromptedPaywall = prompted.owner === owner && prompted.value;
  const userEmail = cloudUser?.email?.trim().toLowerCase() || '';
  const isPremium = usePremiumAccess(cloudUser ? owner : null, userEmail, sessionReady, billingRefreshToken, awaitingCheckout);

  useEffect(() => {
    setActiveTab('dashboard');
    setMascotCelebrate(false);
    setShowPaywall(false);
    setPendingPaywall(false);
    setPrompted({ owner, value: readBoolean(promptedKey(owner)) });
    setSignOutError(false);
    setSessionSync({ owner, failed: false });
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
        // Celebrate only after a kept day or level-up, and never during a running block
        // (this handler already returns the user to the dashboard).
        if (outcome.firstKeptToday || outcome.levelUp) setMascotCelebrate(true);
      } catch { /* gamification must not block session completion */ }
    }
    if (cloudUser) {
      const completionOwner = owner;
      void recordFocusSession({
        sessionId: session.id, userId: cloudUser.id, mission: session.mission,
        durationSeconds: session.durationSeconds, completedAt: session.completedAt,
      }).then((saved) => {
        if (latestOwner.current === completionOwner) setSessionSync({ owner: completionOwner, failed: !saved });
      }).catch(() => {
        if (latestOwner.current === completionOwner) setSessionSync({ owner: completionOwner, failed: true });
      });
    }
    setActiveTab('dashboard');
    setPendingPaywall(stripeCheckoutAllowed);
  };
  const focus = useFocusSession(sessionReady && authenticated && workspace.phase === 'ready' ? owner : null, handleSessionComplete);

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
  const handleGuestLogin = () => { writeBoolean(GUEST_MODE_KEY, true); setGuestEnabled(true); };
  const openPaywall = () => {
    if (!allowStripeCheckout()) return;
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
  const handleUpgradeNow = () => {
    const paymentLink = import.meta.env.VITE_STRIPE_PAYMENT_LINK_URL || 'https://buy.stripe.com/3cI8wP3bbeJJ0eQ02424002';
    const checkoutUrl = new URL(paymentLink);
    if (cloudUser && userEmail.includes('@')) checkoutUrl.searchParams.set('prefilled_email', userEmail);
    openStripeCheckout(checkoutUrl.toString());
  };

  if (!sessionReady || workspace.phase === 'loading') return (
    <div className="min-h-screen bg-navy-dark text-white flex flex-col items-center justify-center gap-3 p-6">
      <h1 className="text-4xl font-serif italic text-gold">Focus Advantage</h1>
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
  if (showPaywall && allowStripeCheckout()) return <Paywall onUpgradeNow={handleUpgradeNow} onNotNow={() => setShowPaywall(false)} />;

  return (
    <Layout activeTab={activeTab} setActiveTab={setActiveTab} userLabel={isGuest ? 'Guest' : userEmail} isGuest={isGuest} onSignOut={handleSignOut}>
      {legacyNotice}
      {signOutError && <p role="alert" className="text-amber-300 p-3">Sign out did not finish. Your account is still open.</p>}
      {workspace.storageFailed && <p role="alert" className="text-amber-300 p-3">Device storage is unavailable. Unsynced changes may be lost if you close this page.</p>}
      {sessionSync.owner === owner && sessionSync.failed && <p role="alert" className="text-amber-300 p-3">Your focus session is saved on this device, but its cloud copy failed.</p>}
      {activeTab === 'dashboard' ? (
        <Dashboard key={owner}
          mission={data.current_mission} reviewNote={data.last_review}
          setMission={(current_mission) => workspace.update({ current_mission })}
          onMissionStart={(current_mission) => { workspace.update({ current_mission }); setMascotCelebrate(false); setActiveTab('timer'); }}
          onSaveReview={handleSaveReview} onOpenPaywall={openPaywall} isPremium={isPremium}
          showPremiumOffer={stripeCheckoutAllowed} history={focus.history} activeSession={focus.session !== null}
          missionSaveStatus={workspace.statuses.current_mission} reviewSaveStatus={workspace.statuses.last_review}
          storageFailed={workspace.storageFailed} onRetrySave={workspace.retry}
          mascotState={mascotCelebrate ? 'celebrate' : 'idle'} onCelebrateEnd={() => setMascotCelebrate(false)}
        />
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
