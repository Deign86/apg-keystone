import Anthropic from '@anthropic-ai/sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { explainClaude, MODEL, tryKey, write } from '../src/claude.js';
import { Pasted, wholeKey } from '../src/key.js';
import { Letter, letterAsked, letterFrom } from '../src/letter.js';
import { Reason, reasonAsked, reasonFrom } from '../src/letter-reason.js';
import { Ask, asked, forSms, SYSTEM } from '../src/owner-text.js';
import { HOW, Photos, readFrom, READING, shown } from '../src/tarp-photo.js';

// What the functions decide, against a stand-in for Claude's server. Who may call them, and the key kept where nobody reads
// it, is e2e/cloud/claude.e2e.ts, against the real firestore.rules.

const KEY = `sk-ant-api03-${'x'.repeat(40)}`;

interface Body { stop_reason?: string; content?: { type: string; text?: string; thinking?: string }[]; type?: string; error?: { type: string; message: string } }

/** A Claude that answers every question this way. */
function claudeAnswers(status: number, body: Body) {
  const heard = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

  vi.stubGlobal('fetch', heard);

  return heard;
}

const failure = (type: string, message: string): Body => ({ type: 'error', error: { type, message } });

/** What a failed try of the key is told as. */
const said = async () => tryKey(KEY).then(() => 'nothing', (e: Error) => explainClaude(e).message);

afterEach(() => vi.unstubAllGlobals());

describe('the ask', () => {
  it('leaves out what is not known, and tells the calls', () => {
    const text = asked(Ask.parse({ offer: 'For lease', place: ' Shaw Boulevard ', calls: ['Nov 2, 2026: No answer'] }));

    expect(text).toContain('Place: Shaw Boulevard\n');
    expect(text).toContain('- Nov 2, 2026: No answer');
    expect(text).not.toMatch(/Property|Contact|Notes/);
    expect(asked(Ask.parse({}))).toContain('No calls yet.');
  });

  it('introduces an admin of Alpha Premier Realty, and never tells Claude who is asking', () => {
    const before = { from: 'Ana Cruz', company: 'ALPHA PREMIER GROUP OF COMPANIES OPC', place: 'Shaw Boulevard' };

    expect(SYSTEM).toContain('Introduce the sender as an admin of Alpha Premier Realty');
    expect(asked(Ask.parse(before))).not.toMatch(/Ana Cruz|ALPHA PREMIER/);
  });

  it('is refused when it is not one, or too long to be a lead', () => {
    for (const wrong of [null, 'a lead', { notes: 'x'.repeat(1001) }, { place: 7 }, { calls: 'none' }, { calls: Array.from({ length: 201 }, () => 'x') }]) expect(Ask.safeParse(wrong).success).toBe(false);
    expect(Ask.parse({ calls: Array.from({ length: 30 }, (_, i) => String(i)) }).calls).toEqual(Array.from({ length: 20 }, (_, i) => String(i + 10)));
  });
});

describe('the text', () => {
  it('is what Sonnet wrote, without its thinking', async () => {
    const heard = claudeAnswers(200, { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: ' Good day. ' }] });

    expect(await write(KEY, 'system', 'ask')).toBe('Good day.');
    const sent = JSON.parse(String(heard.mock.calls[0][1]?.body));

    expect([sent.model, MODEL, sent.messages[0].content]).toEqual(['claude-sonnet-5-6', 'claude-sonnet-5-6', 'ask']);
  });

  it('is none when it was cut short, refused or empty', async () => {
    for (const body of [{ stop_reason: 'max_tokens', content: [{ type: 'text', text: 'Good d' }] }, { stop_reason: 'refusal', content: [] }, { stop_reason: 'end_turn', content: [] }]) {
      claudeAnswers(200, body);
      expect(await write(KEY, 'system', 'ask')).toBeNull();
    }
  });

  it('is in letters a plain SMS holds', () => {
    expect(forSms('We’re “Alpha” — in Parañaque… 9–5')).toBe('We\'re "Alpha", in Parañaque... 9-5');
  });
});

describe('the reason in an excuse letter', () => {
  it('is told without who is absent or when, whatever is sent', () => {
    const text = reasonAsked(Reason.parse({ said: ' may sakit ako ', category: 'Medical', group: false, kind: 'employee', name: 'Ana Cruz', from: '2026-11-03' }));

    expect(text).toContain('<reason>\nmay sakit ako\n</reason>');
    expect(text).toContain('one person, an employee.');
    expect(text).toContain('Kind of reason: Medical');
    expect(text).not.toMatch(/Ana Cruz|2026/);

    for (const wrong of [null, {}, { said: ' a ' }, { said: 'x'.repeat(1001) }, { said: 'sick', kind: 'boss' }]) expect(Reason.safeParse(wrong).success).toBe(false);
  });

  it('comes back on one line, and not at all when it does not fit the letter', () => {
    expect(reasonFrom('"as I am unwell and\nneed to rest at home"')).toBe('as I am unwell and need to rest at home');

    for (const answer of [null, 'as I am sick', `as I ${'x'.repeat(400)}`]) expect(reasonFrom(answer)).toBeNull();
  });
});

describe('a whole excuse letter', () => {
  const body = 'I respectfully ask for permission to be absent [days] because I am unwell.\n\nThank you for your kind consideration.';

  it('is asked for by its reason, never by who or when', () => {
    const text = letterAsked(Letter.parse({ said: ' may sakit ako ', category: 'Medical', group: false, kind: 'employee', span: 'half', name: 'Ana Cruz', from: '2026-11-03' }));

    expect(text).toContain('<reason>\nmay sakit ako\n</reason>');
    expect(text).toContain('one employee, who writes as "I". They ask for half a day.');

    for (const kept of ['Ana', '2026']) expect(text).not.toContain(kept);

    expect(letterAsked(Letter.parse({ said: 'thesis', group: true }))).toContain('a group of interns, who write as "we"');

    for (const wrong of [null, {}, { said: ' a ' }, { said: 'x'.repeat(1001) }, { said: 'sick', span: 'year' }]) expect(Letter.safeParse(wrong).success).toBe(false);
  });

  it('is taken in its paragraphs, with one place for the days', () => {
    expect(letterFrom(`  ${body.replace('because', '\nbecause')}\n `)).toBe(body);

    for (const answer of [null, 'I am sick [days].', body.replace('[days]', 'tomorrow'), `${body} [days]`, `${body} ${'x'.repeat(1000)}`, `${body}\n\na\n\nb\n\nc`]) expect(letterFrom(answer)).toBeNull();
  });
});

describe('a photo of a sign', () => {
  const jpeg = '/9j/4AAQSkZJRg==';
  const read = { numbers: ['0917 555 0142'], offer: 'Lease', property: 'Warehouse' };

  it('is a JPEG of a size worth reading, four at most', () => {
    expect(Photos.safeParse({ photos: [jpeg] }).success).toBe(true);

    for (const wrong of [null, {}, { photos: [] }, { photos: Array(5).fill(jpeg) }, { photos: ['iVBORw0KGgo='] }, { photos: ['https://example.com/a.jpg'] }, { photos: [`/9j/${'A'.repeat(2_500_000)}`] }]) expect(Photos.safeParse(wrong).success).toBe(false);
  });

  it('is shown to Sonnet, which answers in one shape', async () => {
    const heard = claudeAnswers(200, { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(read) }] });

    expect(readFrom(await write(KEY, READING, shown({ photos: [jpeg] }), HOW))).toEqual(read);
    const sent = JSON.parse(String(heard.mock.calls[0][1]?.body));

    expect(sent.model).toBe('claude-sonnet-5-6');
    expect(sent.messages[0].content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpeg } });
    expect(sent.output_config.format.schema.required).toEqual(['numbers', 'offer', 'property']);
  });

  it('is not read when the answer is cut short or is something else', async () => {
    claudeAnswers(200, { stop_reason: 'schema_enforcement_failed', content: [{ type: 'text', text: '{"numbers":["09' }] });
    expect(readFrom(await write(KEY, READING, shown({ photos: [jpeg] }), HOW))).toBeNull();

    for (const answer of [null, 'A sign.', '{}', JSON.stringify({ ...read, offer: 'Swap' })]) expect(readFrom(answer)).toBeNull();
    // What has no digit in it is no number.
    expect(readFrom(JSON.stringify({ ...read, numbers: ['none', ' 8555 01?9 '] }))?.numbers).toEqual(['8555 01?9']);
  });
});

describe('the key', () => {
  it('is taken whole, and no other kind', () => {
    expect(wholeKey(Pasted.parse({ key: ` ${KEY}\n` }).key)).toBe(KEY);
    expect(() => wholeKey('')).toThrow('not a whole Claude API key');
    expect(() => wholeKey(KEY.slice(0, 15))).toThrow('not a whole Claude API key');
    expect(() => wholeKey(`${KEY} ${KEY}`)).toThrow('not a whole Claude API key');
    expect(() => wholeKey(`sk-ant-admin01-${'x'.repeat(40)}`)).toThrow('Admin key');
  });

  it('is explained when Claude does not answer with it, never showing it', async () => {
    claudeAnswers(200, { stop_reason: 'max_tokens', content: [] });
    expect(await said()).toBe('nothing');
    claudeAnswers(401, failure('authentication_error', 'invalid x-api-key'));
    expect(await said()).toContain('Anthropic does not accept the Claude API key.');
    claudeAnswers(400, failure('invalid_request_error', 'Your credit balance is too low to access the Anthropic API.'));
    expect(await said()).toBe('Anthropic refused the request: Your credit balance is too low to access the Anthropic API.');
    expect(explainClaude(new Anthropic.APIConnectionError({ message: `no route ${KEY}` })).message).toBe('Claude could not be reached. Try again in a minute.');
    expect(explainClaude(new Error(KEY)).message).not.toContain(KEY);
  });
});
