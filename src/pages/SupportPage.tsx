import React from 'react';
import { Mail } from 'lucide-react';
import { COMPANY_ADDRESS, COMPANY_NAME, SUPPORT_EMAIL, SUPPORT_MAILTO } from '../lib/brand';
import { LegalSection, LegalShell } from '../components/LegalShell';

export const SupportPage: React.FC = () => (
  <LegalShell title="Support">
    <p>
      Email {SUPPORT_EMAIL} if you need help with Focus Advantage. If you have an account, write from the address you
      use to sign in and describe what happened.
    </p>

    <a href={SUPPORT_MAILTO} className="gold-button w-full px-6 sm:w-auto">
      <Mail size={16} aria-hidden="true" />
      Email {SUPPORT_EMAIL}
    </a>

    <LegalSection title="Who we are">
      <p>{COMPANY_NAME}, {COMPANY_ADDRESS}</p>
    </LegalSection>
  </LegalShell>
);
