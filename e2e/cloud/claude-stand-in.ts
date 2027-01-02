import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

// Claude, for the cloud suite: the address Keystone's functions ask in the tests' project (apps/server/.env.demo-keystone). It answers as
// the Messages API does, so no test reaches the real one or needs a key.

const PORT = 5099;

/** The only key it knows. Made up. */
export const GOOD_KEY = `sk-ant-api03-${'made-up-'.repeat(5)}ab12`;
export const BAD_KEY = `sk-ant-api03-${'made-up-'.repeat(5)}zz99`;

/** What it was asked: the key, the words of the last message, and how many photos came with them. */
export interface Asked { key: string; text: string; photos: number }

interface Block { type: string; text?: string }

export interface StandIn {
  asked: Asked[];
  /** What it writes from now on; held back until `go` when given. */
  writes(text: string, go?: Promise<void>): void;
  /** Turns every question away from now on, as Anthropic does with this status, until it `writes` again. */
  refuses(status: number, type: string, message: string): void;
  close(): Promise<void>;
}

/** Starts it. Close it when the test is done. */
export async function claudeStandIn(): Promise<StandIn> {
  const asked: Asked[] = [];
  let text = '';
  let wait: Promise<void> | undefined;
  let refusal: { status: number; type: string; message: string } | undefined;

  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];

    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    // The SDK signs in with the key as a bearer token; older ones put it in a header of its own.
    const key = req.headers.authorization?.replace('Bearer ', '') ?? String(req.headers['x-api-key']);
    const body = JSON.parse(Buffer.concat(chunks).toString());

    const said: string | Block[] = body.messages.at(-1).content;
    const blocks = Array.isArray(said) ? said : [{ type: 'text', text: said }];

    asked.push({ key, text: blocks.map((b) => b.text ?? '').join(''), photos: blocks.filter((b) => b.type === 'image').length });
    await wait;
    res.setHeader('content-type', 'application/json');

    if (key !== GOOD_KEY) {
      res.statusCode = 401;
      res.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }));

      return;
    }

    if (refusal) {
      const { status, type, message } = refusal;

      res.statusCode = status;
      // The library asks again by itself unless it is told not to, which only slows the tests.
      res.setHeader('x-should-retry', 'false');
      res.end(JSON.stringify({ type: 'error', error: { type, message } }));

      return;
    }

    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: { input_tokens: 1, output_tokens: 1 } }));
  });

  await new Promise<void>((up) => { server.listen(PORT, '127.0.0.1', up); });
  // SAFETY: a server listening on a port, not a pipe, has an address with one.
  const { port } = server.address() as AddressInfo;

  if (port !== PORT) throw new Error(`The stand-in for Claude is on ${port}, where the functions do not look.`);

  return {
    asked,
    writes(next, go) { text = next; wait = go; refusal = undefined; },
    refuses(status, type, message) { refusal = { status, type, message }; },
    close: () => new Promise((done) => { server.close(() => done()); server.closeAllConnections(); }),
  };
}
