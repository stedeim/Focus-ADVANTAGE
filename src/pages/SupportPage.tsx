import React from 'react';
import { Mail } from 'lucide-react';
import { COMPANY_ADDRESS, COMPANY_NAME, LEGAL_ROUTES, SUPPORT_EMAIL, SUPPORT_MAILTO } from '../lib/brand';
import { AppLink } from '../components/AppLink';
import { LegalSection, LegalShell } from '../components/LegalShell';

export const SupportPage: React.FC = () => (
  <LegalShell title="Support">
    <p>
      Email <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gold underline">{SUPPORT_EMAIL}</a> if you need help
      with Focus Advantage. If you have an account, write from the address you use to sign in and tell us what happened.
    </p>

    <a href={SUPPORT_MAILTO} className="gold-button w-full px-6 sm:w-auto">
      <Mail size={16} aria-hidden="true" />
      Email {SUPPORT_EMAIL}
    </a>

    <p>
      Want to delete your account? The{' '}
      <AppLink to={LEGAL_ROUTES.deleteAccount} className="text-gold underline">Delete your account</AppLink> page
      explains how.
    </p>

    <LegalSection title="Who we are">
      <p>{COMPANY_NAME}, {COMPANY_ADDRESS}, Canada</p>
    </LegalSection>
  </LegalShell>
);
