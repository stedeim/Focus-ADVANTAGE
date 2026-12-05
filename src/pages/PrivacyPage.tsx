import React from 'react';
import { COMPANY_ADDRESS, COMPANY_NAME, LEGAL_LAST_UPDATED, LEGAL_ROUTES, SITE_URL, SUPPORT_EMAIL } from '../lib/brand';
import { AppLink } from '../components/AppLink';
import { LegalSection, LegalShell } from '../components/LegalShell';

export const PrivacyPage: React.FC = () => (
  <LegalShell title="Privacy Policy" updated={LEGAL_LAST_UPDATED}>
    <p>
      This policy covers the Focus Advantage web app at{' '}
      <a href={SITE_URL} className="text-gold underline">{SITE_URL}</a>. Focus Advantage is made for adults. This policy
      says what we collect, why, who helps us run the service, and how you can see, fix or delete your data.
    </p>

    <LegalSection title="Who is responsible">
      <p>
        {COMPANY_NAME} runs Focus Advantage. Our address is {COMPANY_ADDRESS}, Canada. Write to us at{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gold underline">{SUPPORT_EMAIL}</a> with any privacy
        question, including how the companies listed below handle your data.
      </p>
    </LegalSection>

    <LegalSection title="What we collect">
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Account details.</strong> If you sign in, we keep your email address and a display name. You can type
          a name when you sign in. If you leave it blank, we use the part of your email address before the @. You sign
          in with an emailed link, so we do not store a password.
        </li>
        <li>
          <strong>Focus data you create.</strong> If you sign in, we save your setup answers (your kind of work, how
          long you can focus and your 30-day goal), your current mission, your latest review note and your streak. We
          also save a record of each focus session you finish: the mission, how long it ran and when it ended.
        </li>
        <li>
          <strong>Subscription status.</strong> To check whether Premium is active, the app sends your email address to
          our billing check. It returns your Premium status, the customer and subscription identifiers Stripe gives us,
          and the end date of your current billing period. Stripe takes the payment. We never see your full card number.
        </li>
      </ul>
      <p>
        <strong>On your device.</strong> If you use the app as a guest, your setup answers, mission, review note, streak
        and session count stay in your browser's storage on your device. We do not receive them. When you are signed in,
        your browser also keeps a copy of this data and your sign-in session.
      </p>
      <p>We do not collect your location, contacts, photos or microphone. The app has no advertising or analytics trackers.</p>
    </LegalSection>

    <LegalSection title="How we use it">
      <p>
        We use your data to sign you in, restore your setup, mission and streak when you sign in on another device, show
        whether Premium is active, send sign-in emails, keep the service secure and answer your messages. We do not sell
        personal information and we do not share it for advertising.
      </p>
    </LegalSection>

    <LegalSection title="Who helps us run it">
      <p>We use three companies to run the service:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Supabase</strong> runs sign-in, sends the emailed sign-in link and hosts the database for signed-in
          accounts.
        </li>
        <li>
          <strong>Stripe</strong> processes Premium payments.
        </li>
        <li>
          <strong>Vercel</strong> hosts the web app.
        </li>
      </ul>
      <p>These companies handle data under their own terms.</p>
    </LegalSection>

    <LegalSection title="How long we keep it">
      <p>
        We keep your cloud data while your account is open. When we delete your account, we remove your profile (email,
        display name, setup answers, mission, review note, streak and Premium status) and your focus session records. We
        may keep payment and tax records for as long as the law requires. Data in your browser stays there until you
        clear it.
      </p>
    </LegalSection>

    <LegalSection title="Your choices">
      <p>You can ask us to:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>send you a copy of your data</li>
        <li>correct it</li>
        <li>delete your account</li>
      </ul>
      <p>
        Email <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gold underline">{SUPPORT_EMAIL}</a> from the address
        you sign in with and tell us what you want. We may ask you to confirm the request before we act on it. The{' '}
        <AppLink to={LEGAL_ROUTES.deleteAccount} className="text-gold underline">Delete your account</AppLink> page has
        the same steps. If you have Premium, deleting your account does not cancel your Stripe subscription. Ask us to
        cancel it in the same email.
      </p>
    </LegalSection>

    <LegalSection title="Children">
      <p>
        Focus Advantage is not for children under 13, and we do not knowingly collect their data. If you think a child
        has an account, email us and we will delete it.
      </p>
    </LegalSection>

    <LegalSection title="Where data is stored">
      <p>
        Our providers may store and process data outside Canada, including in the United States. By using the service
        you agree to that transfer.
      </p>
    </LegalSection>

    <LegalSection title="Security">
      <p>
        Data travels over encrypted connections. Your cloud data is tied to your account, and other users can't read it.
        No system is perfectly secure. If a breach affects you, we will tell you.
      </p>
    </LegalSection>

    <LegalSection title="Changes">
      <p>
        If we change this policy, we will post the new version on this page and update the last-updated date above. If a
        change affects how we use the data you already gave us, we will also email signed-in members.
      </p>
    </LegalSection>
  </LegalShell>
);
