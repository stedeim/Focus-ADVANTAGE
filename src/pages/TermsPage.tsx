import React from 'react';
import { COMPANY_ADDRESS, COMPANY_NAME, LEGAL_LAST_UPDATED, LEGAL_ROUTES, SITE_URL, SUPPORT_EMAIL } from '../lib/brand';
import { AppLink } from '../components/AppLink';
import { LegalSection, LegalShell } from '../components/LegalShell';

export const TermsPage: React.FC = () => (
  <LegalShell title="Terms of Service" updated={LEGAL_LAST_UPDATED}>
    <p>
      These terms apply when you use the Focus Advantage web app at{' '}
      <a href={SITE_URL} className="text-gold underline">{SITE_URL}</a>. {COMPANY_NAME} runs it. By using it you agree to
      these terms. If you do not agree, please do not use the service.
    </p>

    <LegalSection title="The service">
      <p>
        Focus Advantage helps you set one mission, run a 25-minute focus session and keep a short review. Features can
        change, pause or end over time.
      </p>
    </LegalSection>

    <LegalSection title="Accounts">
      <p>
        You can use the app as a guest, with data kept on your device, or sign in with an emailed link. You are
        responsible for the inbox you use to sign in. Use the service lawfully and do not try to break or misuse it.
      </p>
    </LegalSection>

    <LegalSection title="Premium">
      <p>
        Premium is an optional paid subscription. You buy it on the web through Stripe, and the checkout page shows the
        price before you pay. Subscriptions renew until you cancel. To cancel, or to ask about a charge or a refund,
        email <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gold underline">{SUPPORT_EMAIL}</a>.
      </p>
      <p>Deleting your Focus Advantage account does not cancel your Stripe subscription, so ask us to cancel it too.</p>
    </LegalSection>

    <LegalSection title="Your content">
      <p>
        You own the missions, reviews and notes you write. You let us store and display them so the app works, including
        syncing them to your account.
      </p>
    </LegalSection>

    <LegalSection title="Availability and limits">
      <p>
        We provide the service as is and work to keep it running, but we cannot promise it will never be interrupted or
        that it will give you a particular result.
      </p>
      <p>
        To the extent the law allows, we are not liable for lost data, lost profits or indirect damages. Our total
        liability to you will not exceed what you paid us in the 12 months before the claim, or $20 CAD if you paid
        nothing.
      </p>
    </LegalSection>

    <LegalSection title="Privacy and deletion">
      <p>
        Our <AppLink to={LEGAL_ROUTES.privacy} className="text-gold underline">Privacy Policy</AppLink> explains how we
        handle your data. To delete your account, email{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gold underline">{SUPPORT_EMAIL}</a> from the address you
        sign in with. The{' '}
        <AppLink to={LEGAL_ROUTES.deleteAccount} className="text-gold underline">Delete your account</AppLink> page has
        the same steps.
      </p>
    </LegalSection>

    <LegalSection title="Changes">
      <p>
        We may update these terms. A change applies from the last-updated date at the top and does not reach back to
        disputes that started before it. Changes do not take away a subscription you have already paid for.
      </p>
    </LegalSection>

    <LegalSection title="Governing law">
      <p>
        These terms follow the laws of the Province of Alberta and the federal laws of Canada that apply there. Courts
        in Alberta can hear disputes, unless the consumer law where you live says otherwise.
      </p>
    </LegalSection>

    <LegalSection title="Contact">
      <p>
        {COMPANY_NAME}, {COMPANY_ADDRESS}. Email{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gold underline">{SUPPORT_EMAIL}</a>.
      </p>
    </LegalSection>
  </LegalShell>
);
