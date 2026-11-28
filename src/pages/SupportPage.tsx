import React from 'react';
import { Mail } from 'lucide-react';
import { COMPANY_ADDRESS, COMPANY_NAME, LEGAL_ROUTES, SUPPORT_EMAIL, SUPPORT_MAILTO } from '../lib/brand';
import { AppLink } from '../components/AppLink';
import { LegalSection, LegalShell } from '../components/LegalShell';

export const SupportPage: React.FC = () => (
  <LegalShell title="Support">
    <p>Email is the fastest way to reach a person. We read every message.</p>

    <a href={SUPPORT_MAILTO} className="gold-button w-full px-6 sm:w-auto">
      <Mail size={16} aria-hidden="true" />
      Email {SUPPORT_EMAIL}
    </a>

    <LegalSection title="What to include">
      <ul className="list-disc space-y-1 pl-5">
        <li>The email you use to sign in, if you have an account</li>
        <li>Whether you use iPhone, Android or the web</li>
        <li>What you expected and what happened instead</li>
      </ul>
    </LegalSection>

    <LegalSection title="Common requests">
      <ul className="list-disc space-y-1 pl-5">
        <li>The sign-in link did not arrive</li>
        <li>Restoring your history after you reinstall the app</li>
        <li>Premium on the web, or an Apple subscription</li>
        <li>
          Deleting your account. The{' '}
          <AppLink to={LEGAL_ROUTES.deleteAccount} className="text-gold underline">Delete account</AppLink> page has the steps.
        </li>
      </ul>
    </LegalSection>

    <LegalSection title="Who we are">
      <p>{COMPANY_NAME}, {COMPANY_ADDRESS}</p>
    </LegalSection>
  </LegalShell>
);
