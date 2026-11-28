import React from 'react';
import { COMPANY_ADDRESS, COMPANY_NAME, LEGAL_EFFECTIVE_DATE, LEGAL_ROUTES, SITE_URL, SUPPORT_EMAIL } from '../lib/brand';
import { AppLink } from '../components/AppLink';
import { LegalSection, LegalShell } from '../components/LegalShell';

export const PrivacyPage: React.FC = () => (
  <LegalShell title="Privacy Policy" effective={LEGAL_EFFECTIVE_DATE}>
    <p>
      This policy covers the Focus Advantage app for iPhone, Android and the web, and the website at{' '}
      <a href={SITE_URL} className="text-gold underline">{SITE_URL}</a>. It says what we collect, why, who helps us
      run the service, and how you can see, fix or delete your data.
    </p>

    <LegalSection title="Who is responsible">
      <p>
        {COMPANY_NAME} runs Focus Advantage. Our address is {COMPANY_ADDRESS}, Canada. Write to us at{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gold underline">{SUPPORT_EMAIL}</a> with any privacy question.
      </p>
    </LegalSection>

    <LegalSection title="What we collect">
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Account details.</strong> Your email address, and a display name if you give one. You sign in with an emailed link, so we do not store a password.</li>
        <li><strong>Focus data you create.</strong> Your setup answers, your mission, your quick review notes, your streak and your completed focus sessions.</li>
        <li><strong>Email choices.</strong> Your reminder and summary preferences and your time zone. Optional emails are off until you turn them on.</li>
        <li><strong>Subscription status.</strong> Whether Premium is active, plus the identifiers our payment providers give us. Stripe handles web payments and Apple handles iPhone purchases. We never see your full card number.</li>
        <li><strong>Premium tools.</strong> If you use Premium tools, the planner, review and tool entries you save.</li>
        <li><strong>On your device.</strong> Guest progress stays on your device and is not sent to us.</li>
      </ul>
      <p>We do not collect your location, contacts, photos or microphone. We do not run advertising or analytics trackers in the app.</p>
    </LegalSection>

    <LegalSection title="How we use it">
      <p>
        We use your data to sign you in, restore your mission, streak and history on any device, show whether Premium is
        active, send the emails you ask for, keep the service secure and answer your messages. We do not sell personal
        information and we do not share it for advertising.
      </p>
    </LegalSection>

    <LegalSection title="Who helps us run it">
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Supabase</strong> hosts sign-in and the database for signed-in accounts.</li>
        <li><strong>Stripe</strong> processes Premium payments on the web.</li>
        <li><strong>Apple</strong> processes Premium purchases made in the iPhone app.</li>
        <li><strong>Resend</strong> delivers sign-in and account emails.</li>
        <li><strong>Systeme.io</strong> holds your email contact record so we can send the optional emails you choose.</li>
        <li><strong>Vercel</strong> hosts the web app and this website.</li>
        <li><strong>OpenAI</strong> processes the text you type into the Premium coach and checks Premium circle posts, when those features are switched on. [OWNER TO CONFIRM: coach and circles in v1?]</li>
      </ul>
      <p>These companies handle data under their own terms and only to provide their part of the service.</p>
    </LegalSection>

    <LegalSection title="Website and book (focusadvantage.io)">
      <p>
        If you sign up for the free tools or buy a book product on the website, we collect your email address and your
        purchase confirmation. Systeme.io hosts the members area and sends account and product emails. Stripe takes the
        payment. The site keeps standard server logs and uses the cookies it needs to keep you signed in. We send marketing
        emails only to people who signed up, and every one has an unsubscribe link.
      </p>
    </LegalSection>

    <LegalSection title="How long we keep it">
      <p>
        We keep your cloud data while your account is open. When you delete your account we remove your profile, your
        sessions and your email preferences. We may keep payment and tax records for as long as the law requires.
        Data on your own device stays there until you clear it or remove the app.
      </p>
    </LegalSection>

    <LegalSection title="Your choices">
      <p>
        You can ask for a copy of your data, ask us to correct it or ask us to delete it. In the app, open Account to
        export your data or delete your account. The{' '}
        <AppLink to={LEGAL_ROUTES.deleteAccount} className="text-gold underline">Delete account</AppLink>{' '}
        page explains the steps. You can also email {SUPPORT_EMAIL}. You can turn optional emails off in Account or with the
        unsubscribe link in any email.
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
        Our providers may store and process data outside Canada, including in the United States. By using the service you
        agree to that transfer.
      </p>
    </LegalSection>

    <LegalSection title="Security">
      <p>
        Data travels over encrypted connections, and only your signed-in account can read your cloud history. No system is
        perfectly secure. If a breach affects you, we will tell you.
      </p>
    </LegalSection>

    <LegalSection title="Changes">
      <p>If we change this policy in a way that matters, we will update the effective date above and tell signed-in members by email.</p>
    </LegalSection>
  </LegalShell>
);
