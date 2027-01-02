import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';

// Claude for the connected systems (docs/adr/0104): List-It, Post-It and the website ask through here, so the company's key stays in
// Keystone's server. Only their own servers may call it, each signed in as its Google service account. What they ask is theirs: the
// words go to Claude, and the answer back, as they are.

interface System { id: string; name: string; /** US dollars a month. The systems keep limits of their own; this one stops a runaway. */ monthlyUsd: number }

const POST_IT: System = { id: 'post-it', name: 'Post-It', monthlyUsd: 50 };

/** Who may ask, by the service account their server runs as. */
export const SYSTEMS = new Map<string, System>([
  ['list-it-functions@apg-keystone.iam.gserviceaccount.com', { id: 'list-it', name: 'List-It', monthlyUsd: 50 }],
  // Post-It is moving from apr-listing-live, where its functions run as the project's default account, to this project, where they need this
  // account of their own: Keystone's functions run as the default one here. One limit for the two.
  ['277080072295-compute@developer.gserviceaccount.com', POST_IT],
  ['post-it-functions@apg-keystone.iam.gserviceaccount.com', POST_IT],
  // The one the website reads the listings folder in Drive with.
  ['apg-drive-sync@gen-lang-client-0871968660.iam.gserviceaccount.com', { id: 'website', name: 'The website', monthlyUsd: 20 }],
]);

/** Where the systems ask, which their Google token must be made for: one made for anything else is refused. */
export const addressIn = (project: string) => `https://asia-southeast1-${project}.cloudfunctions.net/claudeForSystems`;

/** The service account a Google token was made for, or null when it is not a good one for this address. */
export type Verify = (token: string, address: string) => Promise<string | null>;

const google = new OAuth2Client();

export const googleSays: Verify = async (token, address) => {
  try {
    const told = (await google.verifyIdToken({ idToken: token, audience: address })).getPayload();

    return told?.email_verified ? told.email ?? null : null;
  } catch {
    return null;
  }
};

/** What may be asked: one answer, in text. No tools, streaming or fast mode, which cost more and nobody uses; a new need is added here. */
const Question = z.strictObject({
  model: z.string().regex(/^claude-[\w.-]+$/),
  max_tokens: z.number().int().min(1).max(16_000),
  messages: z.array(z.json()).min(1),
  system: z.json().optional(),
  output_config: z.json().optional(),
  thinking: z.json().optional(),
  cache_control: z.json().optional(),
  fallbacks: z.json().optional(),
});

const count = z.number().nullish().transform((n) => n ?? 0);
const Usage = z.object({ input_tokens: count, output_tokens: count, cache_creation_input_tokens: count, cache_read_input_tokens: count });
const Answer = z.object({ model: z.string(), usage: Usage });

/** US dollars for a million tokens, in and out. */
const PRICES = new Map<string, [number, number]>([
  ['claude-haiku-5-5', [0.1, 0.5]], ['claude-sonnet-5-5', [2, 10]], ['claude-sonnet-5-6', [2, 10]], ['claude-opus-5-5', [4, 20]], ['claude-opus-5-6', [4, 20]],
]);

/** What an answer cost, at the most: cached tokens count in full, and a model not named above counts as the dearest. */
export function costOf({ model, usage }: z.infer<typeof Answer>): number {
  const read = usage.input_tokens + usage.cache_creation_input_tokens * 2 + usage.cache_read_input_tokens;
  const [into, out] = PRICES.get(model) ?? [10, 50];
  // Haiku 5.5 costs five times as much for a prompt past 100,000 tokens.
  const times = model === 'claude-haiku-5-5' && read > 100_000 ? 5 : 1;

  return ((read * into + usage.output_tokens * out) * times) / 1_000_000;
}

/** The month in Manila, as 2027-01. */
export const monthAt = (now: number) => new Date(now + 8 * 3_600_000).toISOString().slice(0, 7);

/** What the relay needs of the outside. */
export interface Outside {
  address: string;
  verify: Verify;
  /** The key, or null when nobody has put one in. */
  key(): Promise<string | null>;
  spent(system: string, month: string): Promise<number>;
  spend(system: string, month: string, usd: number): Promise<void>;
  /** A cost that could not be counted, for the log. */
  lost(system: string, usd: number): void;
  now(): number;
}

export interface Asked {
  method: string;
  path: string;
  authorization: string;
  /** Anthropic's own headers, passed on. */
  version: string;
  beta: string;
  body: string;
}

export interface Told { status: number; body: string }

/** A refusal in the shape of Anthropic's own, so each system's Claude library reads it as one. */
const refuse = (status: number, type: string, message: string): Told => ({ status, body: JSON.stringify({ type: 'error', error: { type, message } }) });

const parsed = (text: string) => {
  try {
    return z.json().parse(JSON.parse(text));
  } catch {
    return null;
  }
};

/** Asks Claude for a system, with the company's key. */
export async function relay(asked: Asked, outside: Outside): Promise<Told> {
  const token = /^Bearer (\S+)$/.exec(asked.authorization)?.[1];
  const system = SYSTEMS.get((token && await outside.verify(token, outside.address)) || '');

  if (!system) return refuse(401, 'authentication_error', 'Only the APG systems named in Keystone may ask Claude here.');

  if (asked.method !== 'POST' || asked.path !== '/v1/messages') return refuse(404, 'not_found_error', 'Only POST /v1/messages is answered here.');
  const question = Question.safeParse(parsed(asked.body));

  if (!question.success) return refuse(400, 'invalid_request_error', `Keystone does not pass this on to Claude: ${z.prettifyError(question.error)}`);
  const month = monthAt(outside.now());

  if (await outside.spent(system.id, month) >= system.monthlyUsd) return refuse(403, 'permission_error', `${system.name} has used this month's $${system.monthlyUsd} of Claude in Keystone.`);
  const key = await outside.key();

  if (!key) return refuse(401, 'authentication_error', 'Claude is not set up yet. The CEO or IT puts its key in Keystone, in Settings › Claude API Key.');

  const headers = new Headers({ 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': asked.version || '2023-06-01' });

  if (asked.beta) headers.set('anthropic-beta', asked.beta);
  let answer: Told;

  // Plain HTTP, not Anthropic's library: the question and the answer pass as they are, whatever version of it each system has.
  try {
    const reply = await fetch(`${process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages${asked.beta ? '?beta=true' : ''}`, {
      method: 'POST', headers, body: asked.body, signal: AbortSignal.timeout(110_000),
    });

    answer = { status: reply.status, body: await reply.text() };
  } catch {
    return refuse(502, 'api_error', 'Claude could not be reached. Try again in a minute.');
  }

  const billed = answer.status === 200 ? Answer.safeParse(parsed(answer.body)).data : undefined;

  if (billed) {
    const usd = costOf(billed);

    // It is paid for, so it goes back even when counting it fails.
    await outside.spend(system.id, month, usd).catch(() => outside.lost(system.id, usd));
  }

  return answer;
}
