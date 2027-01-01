import { describe, expect, it } from 'vitest';
import { emptyState, type Ctx } from '@keystone/core';
import { keptLine, keyRemoved, keySaved } from '../src/rules';

const ctx: Ctx = { now: () => new Date(2026, 10, 2, 10, 0), who: { uid: 'u-1', name: 'Ana Cruz', role: 'owner' } };
const kept = { ends: 'ab12', by: 'Ana Cruz', at: new Date(2026, 10, 2, 10, 0).getTime() };

describe('the Claude API key', () => {
  it('is told by its last characters, who put it in and when', () => {
    expect(keptLine(kept)).toBe('In place, ending in ab12. Put in by Ana Cruz on Nov 2, 2026.');
    expect(keptLine({ ...kept, by: '' })).toBe('In place, ending in ab12. Put in on Nov 2, 2026.');
    expect(keptLine(null)).toBe('None yet, so nothing can be drafted.');
  });

  it('is logged as put in and removed, with none of it in the log every member reads', () => {
    const s = keyRemoved(keySaved(emptyState(), kept, ctx).state, ctx).state;

    expect(s.log.map((l) => JSON.stringify(l)).join()).toContain('Claude API key put in by Ana Cruz.');
    expect(JSON.stringify(s)).toContain('Claude API key removed by Ana Cruz.');
    expect(JSON.stringify(s)).not.toContain('ab12');
  });
});
