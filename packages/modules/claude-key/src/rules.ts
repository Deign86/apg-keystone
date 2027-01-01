import { logged, shortDate, stamp, type Change, type ClaudeKeyKept, type Ctx, type TerminalState } from '@keystone/core';

// Claude API Key (docs/adr/0101). The key is never in the saved state, nor in the log: only that one was put in or taken out.

export const ID = 'claude-key';
export const TAG = 'AI';

export const LINE = 'What Keystone asks Claude with when it drafts a text for you to send.';
export const NO_SIGN_IN = 'This Keystone keeps its records on this computer, where nobody signs in, so nothing is drafted and there is no key.';
export const CLOUD_ONLY = 'The key is kept with APG\'s records in the cloud: there, the CEO and IT put it in.';

/** Where a key is made. */
export const CONSOLE = 'https://platform.claude.com/keys/api-keys';

const byWhom = (ctx: Ctx) => (ctx.who ? ` by ${ctx.who.name}` : '');

/** "In place, ending in ab12. Put in by Ana Cruz on Nov 2, 2026." */
export const keptLine = (k: ClaudeKeyKept | null): string =>
  (k ? `In place, ending in ${k.ends}. Put in${k.by && ` by ${k.by}`} on ${shortDate(stamp(new Date(k.at)).slice(0, 10))}.` : 'None yet, so nothing can be drafted.');

export const keySaved = (s: TerminalState, kept: ClaudeKeyKept, ctx: Ctx): Change<ClaudeKeyKept> =>
  ({ state: logged(s, TAG, `Claude API key put in${byWhom(ctx)}.`, ctx), record: kept, message: 'Claude answered, and the key is in place. Drafting works now.' });

export const keyRemoved = (s: TerminalState, ctx: Ctx): Change<null> =>
  ({ state: logged(s, TAG, `Claude API key removed${byWhom(ctx)}.`, ctx), record: null, message: 'The key is removed. Nothing is drafted until there is another.' });
