import React from 'react';
import { COMPANY_NAME, LEGAL_LINKS, SUPPORT_EMAIL } from '../lib/brand';
import { AppLink } from './AppLink';

export const LegalFooter: React.FC<{ className?: string }> = ({ className = '' }) => (
  <footer className={`space-y-2 ${className}`}>
    <nav aria-label="Legal and support" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
      {LEGAL_LINKS.map((link) => (
        <AppLink key={link.to} to={link.to}
          className="inline-flex min-h-11 items-center text-sm font-medium text-white/70 hover:text-gold">
          {link.label}
        </AppLink>
      ))}
    </nav>
    <p className="text-center text-xs text-white/65">
      {COMPANY_NAME} · <a href={`mailto:${SUPPORT_EMAIL}`} className="underline hover:text-gold">{SUPPORT_EMAIL}</a>
    </p>
  </footer>
);
