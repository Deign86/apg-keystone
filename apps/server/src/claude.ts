import Anthropic from '@anthropic-ai/sdk';
import { logger } from 'firebase-functions';
import { z } from 'zod';
import { refusal } from './refusal.js';

// Asking Claude. The key is given to each call, never read from the environment: the company pastes it in Keystone.

export const MODEL = 'claude-sonnet-5-6';

/** A person is waiting: two tries of this long (ms) end before the function does (index.ts). */
const WAIT = 25_000;

const connect = (key: string) => new Anthropic({ apiKey: key, timeout: WAIT, maxRetries: 1 });

/** What an error of Anthropic's holds: its own sentence. */
const Told = z.object({ error: z.object({ message: z.string() }) });

/** Why Claude did not answer, as the sentence to show. */
export function explainClaude(cause: Error): ReturnType<typeof refusal> {
  if (cause instanceof Anthropic.AuthenticationError) return refusal('failed-precondition', 'Anthropic does not accept the Claude API key. The CEO or IT can put a new one in Settings › Claude API Key.');

  if (cause instanceof Anthropic.RateLimitError) return refusal('resource-exhausted', 'Claude is asked too much right now. Try again in a minute.');

  // No credit, or a key that may not use this model: what Anthropic says of it is what the CEO or IT needs.
  if (cause instanceof Anthropic.APIError && cause.status >= 400 && cause.status < 500) {
    logger.error('Claude refused the request', { status: cause.status, type: cause.type });

    const told = Told.safeParse(cause.error);

    return refusal('failed-precondition', `Anthropic refused the request: ${told.success ? told.data.error.message : cause.message}`);
  }

  logger.error('Claude could not be reached', { name: cause.name });

  return refusal('unavailable', 'Claude could not be reached. Try again in a minute.');
}

/** Asks Claude for the least it can, so a key that is wrong, or has no credit, is refused before it is kept. */
export async function tryKey(key: string): Promise<void> {
  await connect(key).messages.create({ model: MODEL, max_tokens: 16, output_config: { effort: 'low' }, messages: [{ role: 'user', content: 'Say OK.' }] });
}

/** What Claude writes for this, or null when it gives no whole answer. `how` is the effort it takes, and the shape of the answer when it is not plain text. */
export async function write(key: string, system: string, ask: Anthropic.Beta.Messages.BetaMessageContentParam, how: Anthropic.Beta.Messages.BetaOutputConfig = { effort: 'low' }): Promise<string | null> {
  const answer = await connect(key).beta.messages.create({
    model: MODEL,
    // Thinking counts towards it, and a short answer needs little.
    max_tokens: 4000,
    output_config: how,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    messages: [{ role: 'user', content: ask }],
  });

  if (answer.stop_reason !== 'end_turn') return null;

  return answer.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim() || null;
}
