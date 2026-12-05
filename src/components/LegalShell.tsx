import React, { useEffect } from 'react';
import { BRAND_NAME } from '../lib/brand';
import { AppLink } from './AppLink';
import { Brand } from './Brand';
import { LegalFooter } from './LegalFooter';

type LegalShellProps = { title: string; updated?: string; children: React.ReactNode };

export const LegalShell: React.FC<LegalShellProps> = ({ title, updated, children }) => {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} · ${BRAND_NAME}`;
    return () => { document.title = previous || BRAND_NAME; };
  }, [title]);

  return (
    <div className="min-h-dvh bg-navy-dark text-white relative">
      <div className="atmosphere" />
      <main id="main-content" className="relative z-10 mx-auto max-w-2xl space-y-8 px-6 py-10 md:py-16">
        <div className="space-y-4">
          <AppLink to="/" className="inline-flex min-h-11 items-center text-sm font-medium text-white/70 hover:text-gold">← Back to app</AppLink>
          <p className="text-lg font-semibold tracking-tight"><Brand /></p>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {updated && <p className="text-sm text-white/70">Last updated: {updated}</p>}
        </div>
        <article className="space-y-6 text-pretty rounded-3xl border border-white/10 bg-white/5 p-6 text-base leading-relaxed text-white/80 md:p-8">
          {children}
        </article>
        <LegalFooter />
      </main>
    </div>
  );
};

export const LegalSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-white">{title}</h2>
    <div className="space-y-3">{children}</div>
  </section>
);
