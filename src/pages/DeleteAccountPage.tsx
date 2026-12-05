import React from 'react';
import { Mail } from 'lucide-react';
import { DELETE_ACCOUNT_MAILTO, SUPPORT_EMAIL } from '../lib/brand';
import { LegalSection, LegalShell } from '../components/LegalShell';

export const DeleteAccountPage: React.FC = () => (
  <LegalShell title="Delete your account">
    <p>
      Email {SUPPORT_EMAIL} from the address you use to sign in and ask us to delete your Focus Advantage account.
    </p>

    <a href={DELETE_ACCOUNT_MAILTO} className="gold-button w-full px-6 sm:w-auto">
      <Mail size={16} aria-hidden="true" />
      Email {SUPPORT_EMAIL}
    </a>

    <LegalSection title="Guest data">
      <p>
        If you use the app as a guest, your data stays on this device. Clear the site data in your browser, or remove
        the app, to erase it.
      </p>
    </LegalSection>
  </LegalShell>
);
