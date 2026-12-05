import React from 'react';
import { Mail } from 'lucide-react';
import { DELETE_ACCOUNT_MAILTO, LEGAL_ROUTES, SUPPORT_EMAIL } from '../lib/brand';
import { AppLink } from '../components/AppLink';
import { LegalSection, LegalShell } from '../components/LegalShell';

export const DeleteAccountPage: React.FC = () => (
  <LegalShell title="Delete your account">
    <p>
      Email <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gold underline">{SUPPORT_EMAIL}</a> from the address you
      use to sign in and ask us to delete your Focus Advantage account. We may ask you to confirm the request before we
      act on it.
    </p>

    <a href={DELETE_ACCOUNT_MAILTO} className="gold-button w-full px-6 sm:w-auto">
      <Mail size={16} aria-hidden="true" />
      Email {SUPPORT_EMAIL}
    </a>

    <LegalSection title="If you have Premium">
      <p>
        Deleting your account <strong>does not cancel your Stripe subscription</strong>. Ask us to cancel it in the same
        email.
      </p>
    </LegalSection>

    <LegalSection title="What we delete">
      <p>
        We remove your profile (email, display name, setup answers, mission, review note, streak and Premium status) and
        your focus session records. We may keep payment and tax records for as long as the law requires.
      </p>
    </LegalSection>

    <LegalSection title="Data in your browser">
      <p>
        Deleting your account does not clear data saved in your browser. If you used the app as a guest, your data stays
        in your browser and we do not receive it. To erase it, clear this site's data in your browser settings on each
        device you used.
      </p>
    </LegalSection>

    <p>
      Our <AppLink to={LEGAL_ROUTES.privacy} className="text-gold underline">Privacy Policy</AppLink> has more detail.
    </p>
  </LegalShell>
);
