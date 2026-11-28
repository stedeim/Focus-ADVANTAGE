import { getBillingStatus, identityFromJwt } from '../_shared/billingAccess.ts';
import { adminClient, cors, env, json } from '../_shared/server.ts';
import { createPremiumHandler } from './handler.ts';
import { coach, isAllowed, type CoachMessage } from './openai.ts';
import { circleAction } from './circles.ts';

async function runCoach(userId: string, messages: unknown) {
  if (Deno.env.get('PREMIUM_COACH_ENABLED') !== 'true') return json({ error: 'The AI Coach is currently unavailable.' }, 503);
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 5 ||
      messages.some((message, index) => !message || message.role !== (index % 2 ? 'assistant' : 'user') ||
        typeof message.content !== 'string' || !message.content.trim() || message.content.length > 1000) ||
      messages.at(-1)?.role !== 'user') {
    return json({ error: 'Send a message of 1 to 1,000 characters.' }, 400);
  }
  env('OPENAI_API_KEY');
  const { data, error } = await adminClient().rpc('reserve_premium_coach_turn', { p_user: userId });
  if (error) throw error;
  if (data !== true) return json({ error: 'You’ve used today’s 10 coach requests. The limit resets at midnight UTC.' }, 429);
  const turns: CoachMessage[] = messages.map(({ role, content }) => ({ role, content: content.trim() }));
  return json({ reply: await coach(turns) });
}

export const premiumToolsHandler = createPremiumHandler({
  authenticate: identityFromJwt,
  hasPremium: async identity => (await getBillingStatus(identity)).premium_active,
  run: async (identity, body) => {
    if (body.action === 'coach') return runCoach(identity.id, body.messages);
    if (typeof body.action === 'string' && body.action.startsWith('circle_')) {
      if (Deno.env.get('PREMIUM_CIRCLES_ENABLED') !== 'true') return json({ error: 'Accountability Circles are currently unavailable.' }, 503);
      return circleAction(adminClient(), identity.id, body, isAllowed);
    }
    return json({ error: 'Unknown Premium tool action.' }, 400);
  },
  json,
  cors,
});
