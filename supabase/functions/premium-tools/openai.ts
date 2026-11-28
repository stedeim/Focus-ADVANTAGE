import { env } from '../_shared/server.ts';

async function openai(path: 'responses' | 'moderations', body: unknown) {
  const response = await fetch(`https://api.openai.com/v1/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('OPENAI_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error('OpenAI request failed.');
  return await response.json();
}

export type CoachMessage = { role: 'user' | 'assistant'; content: string };

export async function coach(messages: CoachMessage[]) {
  const result = await openai('responses', {
    model: Deno.env.get('FOCUS_COACH_MODEL')?.trim() || 'gpt-5.4-mini',
    store: false,
    instructions: 'You are the Focus Advantage productivity coach. Help users choose one realistic focus task, build a 25-minute block, reflect on distractions, or plan the next step. Ask at most one question. Use plain text and keep answers under 120 words. Do not claim access to user history, accounts, or other apps. Do not offer professional health, legal, or financial advice.',
    input: messages,
    reasoning: { effort: 'low' },
    max_output_tokens: 400,
  });
  const text = result.output?.filter((item: { type: string }) => item.type === 'message')
    .flatMap((item: { content?: { type: string; text?: string }[] }) => item.content ?? [])
    .filter((part: { type: string }) => part.type === 'output_text')
    .map((part: { text?: string }) => part.text ?? '').join('\n').trim();
  if (!text) throw new Error('Coach returned no response.');
  return text;
}

export async function isAllowed(text: string) {
  const result = await openai('moderations', { model: 'omni-moderation-latest', input: text });
  if (typeof result.results?.[0]?.flagged !== 'boolean') throw new Error('Moderation unavailable.');
  return !result.results[0].flagged;
}
