import { expect, it } from 'vitest';
import { emptyState, lineDraft, type Ctx } from '@keystone/core';
import { issuedReceipts } from '../src';
import { newReceipt, removeReceipt, saveReceipt } from '../src/rules';

const ctx: Ctx = { now: () => new Date(2026, 10, 26, 10, 0) };

it('lists the receipts issued for another part, and opens one in the form, or the register once it is removed', () => {
  const r = saveReceipt(emptyState(), { ...newReceipt(emptyState(), ctx), payor: 'Juan Dela Cruz', receivedBy: 'Rosa Lim', lines: [lineDraft({ desc: 'Rent', amount: '500' })] }, ctx);

  expect(issuedReceipts.list(r.state)).toEqual([{ no: 'AR-2026-0001', date: '2026-11-26', payor: 'Juan Dela Cruz', company: '', amount: 50000, mode: 'Cash' }]);

  const shown = (state: typeof r.state) => {
    const said: unknown[] = [];

    issuedReceipts.show({ state, setDraft: (key, draft) => { said.push([key, draft]); }, go: (id) => { said.push(id); } }, 'AR-2026-0001');

    return said;
  };

  expect(shown(r.state)).toEqual([['receipts.draft', expect.objectContaining({ editing: 'AR-2026-0001', payor: 'Juan Dela Cruz' })], ['receipts.view', 'entry'], 'receipts']);
  expect(shown(removeReceipt(r.state, 'AR-2026-0001', ctx).state)).toEqual([['receipts.view', 'register'], 'receipts']);
});
