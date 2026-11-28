import React from 'react';
import { Mail } from 'lucide-react';
import { DELETE_ACCOUNT_MAILTO, LEGAL_ROUTES, SUPPORT_EMAIL } from '../lib/brand';
import { AppLink } from '../components/AppLink';
import { LegalSection, LegalShell } from '../components/LegalShell';

/**
 * Public deletion instructions (used as the Play Store data-deletion URL).
 * The deletion itself runs in the app's Account tab through the account-actions
 * function, which checks a recent sign-in. This page does not delete anything on its own.
 */
export const DeleteAccountPage: React.FC = () => (
  <LegalShell title="Delete your account">
    <p>
      Deleting your account removes your profile, your completed sessions and your email preferences. It cannot be undone.
      Export your data first if you want a copy.
    </p>

    <LegalSection title="Delete in the app">
      <ol className="list-decimal space-y-1 pl-5">
        <li>Open Focus Advantage and sign in. Sign in again if you signed in more than 10 minutes ago.</li>
        <li>Open the Account tab.</li>
        <li>Choose Delete account, type DELETE and confirm.</li>
      </ol>
      <p>
        On the web, open <AppLink to="/?tab=account" className="text-gold underline">your Account tab</AppLink> and follow the same steps.
      </p>
    </LegalSection>

    <LegalSection title="Subscriptions and payments">
      <p>
        You can cancel a web subscription as part of deletion. An Apple subscription stays active until you cancel it in
        your Apple Account settings. We may keep payment and tax records for as long as the law requires.
      </p>
    </LegalSection>

    <LegalSection title="Guest data">
      <p>Guest progress lives only on your device. Remove the app or clear its storage to erase it. We hold no copy.</p>
    </LegalSection>

    <LegalSection title="Cannot sign in?">
      <p>
        Email us from the address you registered with and we will delete the account for you.
      </p>
      <a href={DELETE_ACCOUNT_MAILTO} className="gold-button w-full px-6 sm:w-auto">
        <Mail size={16} aria-hidden="true" />
        Email {SUPPORT_EMAIL}
      </a>
    </LegalSection>

    <p className="text-sm text-white/70">
      See also the <AppLink to={LEGAL_ROUTES.privacy} className="text-gold underline">Privacy Policy</AppLink>.
    </p>
  </LegalShell>
);
