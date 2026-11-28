import { LEGAL_ROUTES, SITE_URL, SUPPORT_EMAIL } from '../lib/brand';
import { AppleSubscription } from './AppleSubscription';
import { iosPurchasesEnabled } from '../services/applePurchase';
import { useState } from 'react';
import type { CompletedFocusSession } from '../lib/focusSession';
import type { WorkspaceData } from '../lib/workspaceStore';
import { isNativeApp } from '../lib/nativeShell';
import { exportData } from '../lib/exportData';
import { AccountServices } from './AccountServices';

type Props = {
  userId?: string; onRefreshPremium: () => void; onDeleted: () => void; email: string; guest: boolean; premium: boolean; workspace: WorkspaceData;
  history: CompletedFocusSession[]; pending: number; syncing: boolean; failed: boolean;
  onRetry: () => void; onSignOut: () => void;
};

export function Account(props: Props) {
  const [exportFailed, setExportFailed] = useState(false);
  const exportDeviceData = async () => {
    setExportFailed(false);
    try {
      const contents = { format: 'focus-advantage-device-export', version: 1,
        exportedAt: new Date().toISOString(), email: props.email || null,
        workspace: props.workspace, recentSessions: props.history,
        note: 'This device workspace and up to 50 recent sessions. This is not a complete cloud-account export.' };
      await exportData(contents, 'focus-advantage-device-data.json');
    } catch { setExportFailed(true); }
  };
  return <section className="glass-card p-6 space-y-6" aria-labelledby="account-heading">
    <div><h2 id="account-heading" className="text-2xl font-bold">Your account</h2>
      <p className="text-white/60 mt-2 break-all">{props.guest ? 'Guest — saved on this device' : props.email}</p></div>
    <dl className="space-y-3">
      <div><dt className="text-white/50">Plan</dt><dd>{props.premium ? 'Premium' : 'Free'}</dd></div>
      <div><dt className="text-white/50">Session sync</dt><dd role="status">{props.guest ? 'Guest sessions stay on this device.'
        : props.failed ? 'Cloud sync needs attention.' : props.syncing ? 'Syncing with your account…'
        : props.pending ? `${props.pending} session${props.pending === 1 ? '' : 's'} waiting to sync.` : 'No sessions waiting to upload.'}</dd></div>
    </dl>
    {!props.guest && <button className="rounded-xl border border-gold/40 px-4 py-3" onClick={props.onRetry} disabled={props.syncing}>
      {props.syncing ? 'Syncing…' : 'Sync history again'}</button>}
    <div className="border-t border-white/10 pt-5 space-y-3">
      <h3 className="font-bold">Keep a copy of your progress</h3>
      <p className="text-sm text-white/60">Your device copy contains your current mission, review and up to 50 recent sessions. It does not include your complete cloud account or billing records.</p>
      <button className="rounded-xl border border-white/20 px-4 py-3" onClick={exportDeviceData}>{isNativeApp() ? 'Save or share device data' : 'Download device data'}</button>
      {exportFailed && <p role="alert" className="text-amber-200">The download could not be created. Please try again.</p>}
    </div>
    {props.userId && iosPurchasesEnabled() && <AppleSubscription accountId={props.userId} premium={props.premium} onRefresh={props.onRefreshPremium} />}
    {props.userId && <AccountServices key={props.userId} userId={props.userId} onDeleted={props.onDeleted} />}
    <nav aria-label="Help and legal" className="flex gap-4 flex-wrap text-sm underline text-white/70">
      <a href={`mailto:${/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(import.meta.env.VITE_SUPPORT_EMAIL || '') ? import.meta.env.VITE_SUPPORT_EMAIL : SUPPORT_EMAIL}`}>Contact support</a>
      {[['Privacy policy', import.meta.env.VITE_PRIVACY_URL || `${SITE_URL}${LEGAL_ROUTES.privacy}`],
        ['Terms', import.meta.env.VITE_TERMS_URL || `${SITE_URL}${LEGAL_ROUTES.terms}`],
        ['Delete account help', `${SITE_URL}${LEGAL_ROUTES.deleteAccount}`]].map(([label, url]) =>
        url?.startsWith('https://') ? <a key={label} href={url} target="_blank" rel="noreferrer">{label}</a> : null)}
    </nav>
    <div className="border-t border-white/10 pt-5 text-sm text-white/60 space-y-2">
      <p>{props.guest ? 'Signing out does not delete your guest progress from this device.' : 'Signing out pauses your timer. Unsynced sessions stay on this device for this account.'}</p>
      <button className="rounded-xl border border-white/20 px-4 py-3 text-white" onClick={props.onSignOut}>Sign out</button>
    </div>
  </section>;
}
