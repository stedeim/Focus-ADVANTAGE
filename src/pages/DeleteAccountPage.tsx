import React, { useState } from 'react';
import { AlertTriangle, Mail } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { DELETE_ACCOUNT_MAILTO, SUPPORT_EMAIL } from '../lib/brand';
import { deleteGuestData, deleteSignedInAccount } from '../services/accountDeletion';
import { AppLink } from '../components/AppLink';
import { LegalSection, LegalShell } from '../components/LegalShell';

type DeleteAccountPageProps = {
  sessionReady: boolean;
  cloudUser: User | null;
  isGuest: boolean;
};

export const DeleteAccountPage: React.FC<DeleteAccountPageProps> = ({
  sessionReady,
  cloudUser,
  isGuest,
}) => {
  const [confirmed, setConfirmed] = useState(false);
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const signedIn = Boolean(cloudUser);
  const canDeleteNow = signedIn || isGuest;

  const handleDelete = async () => {
    if (!confirmed || status === 'working') {
      return;
    }

    setStatus('working');
    setMessage('');

    try {
      if (signedIn) {
        const result = await deleteSignedInAccount();
        if (!result.deleted) {
          setStatus('error');
          setMessage(result.error || 'We could not delete your account. Please try again.');
          return;
        }
        setStatus('done');
        setMessage('Your account and your data are deleted. You can close this page.');
        window.setTimeout(() => {
          window.location.replace('/');
        }, 2500);
        return;
      }

      deleteGuestData();
      setStatus('done');
      setMessage('Guest data on this device is cleared. Nothing was stored in an account.');
      window.setTimeout(() => {
        window.location.replace('/');
      }, 1800);
    } catch (error) {
      setStatus('error');
      setMessage('We could not delete your account. Nothing was removed. Please try again.');
    }
  };

  return (
    <LegalShell title="Delete account">
      <p>
        You can delete your Focus Advantage account and data here. This cannot be undone. Stripe may keep
        payment records for as long as the law requires. If you pay for Premium, cancel it before you
        delete, or email us and we will help.
      </p>

      {!sessionReady ? (
        <p className="text-white/65">Checking whether you are signed in…</p>
      ) : signedIn ? (
        <div className="rounded-2xl border border-white/10 bg-navy-medium/80 px-4 py-3 text-sm text-white/75">
          Signed in as <span className="text-white font-semibold">{cloudUser?.email || 'your account'}</span>.
          Deleting removes your profile, your focus sessions, your billing and email records, and your sign-in.
        </div>
      ) : isGuest ? (
        <div className="rounded-2xl border border-white/10 bg-navy-medium/80 px-4 py-3 text-sm text-white/75">
          You are using guest mode. Your data is only on this device. Clearing it removes everything
          Focus Advantage saved here.
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          You are not signed in on this device. Sign in first so we can delete your account, or email{' '}
          <a href={DELETE_ACCOUNT_MAILTO} className="inline-flex min-h-11 items-center text-gold hover:underline">
            {SUPPORT_EMAIL}
          </a>{' '}
          from the address you registered with.
        </div>
      )}

      <LegalSection title="What we delete">
        <ul className="list-disc pl-5 space-y-1">
          <li>Your mission, review, streak, setup answers and completed focus sessions</li>
          <li>Your billing and email records tied to your address</li>
          <li>Your sign-in, so the same email no longer opens an account</li>
          <li>The copy saved on this device</li>
        </ul>
      </LegalSection>

      <LegalSection title="If it does not work">
        <p>
          If deleting fails, we show you a message and leave everything as it was. You stay signed in, so
          you can try again. If it keeps failing, email {SUPPORT_EMAIL} and we will do it for you.
        </p>
      </LegalSection>

      {canDeleteNow && (
        <div className="space-y-4 pt-2">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-1 h-6 w-6 shrink-0 accent-[#EAB308]"
            />
            <span className="text-sm text-white/75">
              I understand this permanently deletes my Focus Advantage data
              {signedIn ? ' for this signed-in account' : ' on this device'}.
            </span>
          </label>

          <button
            type="button"
            disabled={!confirmed || status === 'working' || status === 'done'}
            onClick={() => void handleDelete()}
            className="w-full rounded-2xl border border-red-400/30 bg-red-500/15 px-4 py-4 text-sm font-bold uppercase tracking-widest text-red-200 hover:bg-red-500/25 disabled:opacity-40 disabled:hover:bg-red-500/15 transition-colors flex items-center justify-center gap-2"
          >
            <AlertTriangle size={16} />
            {status === 'working' ? 'Deleting…' : status === 'error' ? 'Try again' : signedIn ? 'Delete my account' : 'Clear guest data'}
          </button>
        </div>
      )}

      {message && (
        <p role={status === 'error' ? 'alert' : 'status'} className={`text-sm leading-relaxed ${status === 'error' ? 'text-amber-200' : 'text-white/80'}`}>
          {message}
          {status === 'error' && signedIn && (
            <>
              {' '}
              <a href={DELETE_ACCOUNT_MAILTO} className="inline-flex min-h-11 items-center text-gold hover:underline">
                Email us for help
              </a>
              .
            </>
          )}
        </p>
      )}

      <p className="text-sm text-white/65">
        Prefer email?{' '}
        <a href={DELETE_ACCOUNT_MAILTO} className="text-gold hover:underline inline-flex min-h-11 items-center gap-1">
          <Mail size={14} />
          {SUPPORT_EMAIL}
        </a>
        {' · '}
        <AppLink to="/" className="inline-flex min-h-11 items-center text-gold hover:underline">
          Back to app
        </AppLink>
      </p>
    </LegalShell>
  );
};
