import React from 'react';
import { COMPANY_ADDRESS, COMPANY_NAME, LEGAL_LAST_UPDATED, LEGAL_ROUTES, SITE_URL, SUPPORT_EMAIL } from '../lib/brand';
import { AppLink } from '../components/AppLink';
import { LegalSection, LegalShell } from '../components/LegalShell';

export const PrivacyPage: React.FC = () => (
  <LegalShell title="Privacy Policy" updated={LEGAL_LAST_UPDATED}>
    <p>
      This policy covers the Focus Advantage app for iPhone, Android and the web, and the website at{' '}
      <a href={SITE_URL} className="text-gold underline">{SITE_URL}</a>. Focus Advantage is made for adults. This
      policy says what we collect, why, who helps us run the service, and how you can see, fix or delete your data.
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
        <li><strong>Email choices.</strong> Your tips, reminder and weekly summary email preferences and your time zone. Optional emails are off until you turn them on. If we send you an email inviting you back to the app, we record when you first open it and when you first click its main button, using a small image and a tracked link. The feedback email’s button is not tracked. When you are signed in, we also record when you last used the app. We use that time to schedule return reminders and to stop them once you are back.</li>
        <li><strong>Subscription status.</strong> Whether Premium is active, plus the identifiers our payment providers give us. Stripe handles web payments, Apple handles iPhone purchases and Google Play handles Android purchases. We never see your full card number.</li>
        <li><strong>Circles.</strong> If you use Premium circles, the display name you use in circles, the names of circles you create, which circles you belong to, the check-ins you share and any reports or blocks you make. Other members of your circle see the circle name, your display name and your check-ins.</li>
        <li><strong>AI cost records.</strong> If you use the Premium AI coach or Premium circles, we store records with your account id, the time, the kind of request (a coach reply or a circle safety check), the model name, the input and output token counts, and the estimated cost in US dollars. These records do not contain your message, the coach’s reply, or the circle text. Circle-check records are stored only for Premium accounts.</li>
        <li><strong>On your device.</strong> Guest progress and the planner, review and tool entries you save in Premium tools stay on your device and are not sent to us.</li>
      </ul>
      <p>We do not collect your location, contacts, photos or microphone, and the app has no advertising trackers.</p>
    </LegalSection>

    <LegalSection title="How we use it">
      <p>
        We use your data to sign you in, restore your mission, streak and history on any device, show whether Premium is
        active, send sign-in emails and the emails you ask for, note when you last used the app, note the first open of a return reminder and the first click of its main button, write AI coach replies and check circle content for harm, keep estimated costs for those AI requests, keep the service secure and answer your messages. We do not sell personal
        information and we do not share it for advertising.
      </p>
    </LegalSection>

    <LegalSection title="Who helps us run it">
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Supabase</strong> hosts sign-in and the database for signed-in accounts.</li>
        <li><strong>Stripe</strong> processes Premium payments on the web.</li>
        <li><strong>Apple</strong> and <strong>Google</strong> process Premium purchases made in the iPhone and Android apps.</li>
        <li><strong>Resend</strong> delivers sign-in and account emails, and the occasional return reminders you turn on. The 14-day reminder can include your circle name. If it does, Resend receives it.</li>
        <li><strong>Systeme.io</strong> holds your email contact record so we can send the optional emails you choose.</li>
        <li><strong>Vercel</strong> hosts the web app and this website.</li>
        <li>
          <strong>OpenRouter</strong> receives text from the Premium AI coach and from Premium circles, but only after you
          agree in the app. OpenRouter is a separate company. For the current setup, it sends that text on to OpenAI only,
          with no fallback to another company. For the AI coach, we send the message you type (up to 1,000 characters) and
          up to four earlier messages in that conversation, including the coach’s replies. We do not send your mission,
          notes, session history, email or account details unless you type them into a message. Circle display names,
          circle names and check-ins go the same way as coach messages, through OpenRouter to OpenAI only, with no fallback
          to another company, where an OpenAI model checks them for harmful content. If the check can’t run or doesn’t give
          a clear result, nothing is shared with the circle. For circles, we send your display name when you create or join
          a circle, the circle name when you create one, and each check-in you share (up to 400 characters).
        </li>
      </ul>
      <p>These companies handle data under their own terms and only to provide their part of the service.</p>
    </LegalSection>

    <LegalSection title="AI features">
      <p>
        The AI coach and the circle safety check send text to OpenRouter, a separate company from Focus Advantage. For the
        current setup, OpenRouter then sends it on to OpenAI only, with no fallback to another company. We ask for your
        agreement before we send any text to OpenRouter, and we send it for two reasons only:
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>To write a coach reply.</strong> Your message and up to four earlier messages in that conversation, including the coach’s replies, go to OpenRouter, which sends them on to OpenAI only, with no fallback to another company. Each message can be up to 1,000 characters.</li>
        <li><strong>To check for harmful content.</strong> Circle display names, circle names and check-ins go the same way as coach messages, through OpenRouter to OpenAI only, with no fallback to another company, where an OpenAI model checks them for harmful content. If the check can’t run or doesn’t give a clear result, nothing is shared with the circle. We send your display name when you create or join a circle, the name of a circle you create, and each check-in you share (up to 400 characters).</li>
      </ul>
      <p>
        Other circle actions, such as reading the feed, leaving, closing a circle, reporting or blocking, do not send text
        to OpenRouter or OpenAI. OpenRouter and OpenAI handle the text under their own terms. We do not control how long
        they keep it.
      </p>
      <p>
        You can withdraw your agreement at any time in Account &gt; AI consent. After that, no new text goes to OpenRouter
        or OpenAI unless you agree again.
      </p>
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
        sessions, your email preferences and email records, your circle memberships, the circles you created, your check-ins and your reports and blocks, your AI cost records (coach and circle checks), and your AI consent record. We may keep payment and tax records for as long as the law requires.
        Data on your own device stays there until you clear it or remove the app.
      </p>
    </LegalSection>

    <LegalSection title="Your choices">
      <p>
        You can ask for a copy of your data, ask us to correct it or ask us to delete it. In the app, open Account to
        export your data or delete your account. The{' '}
        <AppLink to={LEGAL_ROUTES.deleteAccount} className="text-gold underline">Delete account</AppLink>{' '}
        page explains the steps. You can also email{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gold underline">{SUPPORT_EMAIL}</a>. You can turn optional emails off in Account or with the
        unsubscribe link in any email. You can withdraw your agreement in Account &gt; AI consent.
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
        Data travels over encrypted connections. Your cloud history is tied to your account, and other users can’t read
        it. Members of
        a circle you create or join can see your display name and what you share in it. No system is perfectly secure. If a breach affects you, we will tell you.
      </p>
    </LegalSection>

    <LegalSection title="Changes">
      <p>If we change this policy in a way that matters, we will update the last-updated date above and tell signed-in members by email.</p>
    </LegalSection>
  </LegalShell>
);
