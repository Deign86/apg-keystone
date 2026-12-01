import { describe, expect, it } from 'vitest';
import { refusalOf } from '@keystone/kit/testing';
import { CLOUD_LAYOUT, grantProblem, lineDraft, logged, withModuleData, type Ctx, type FundRequests, type FundsAsk, type Member, type TerminalState } from '@keystone/core';
import {
  askForFunds, askRefusal, deleteProposal, newProposal, nextProposalNo, proposalDocuments, proposalDraftBlank, proposalDraftFrom, proposalDraftOf, proposalLock, proposalOf,
  proposalPreview, proposalsLine, proposalsOf, proposalStanding, PROPOSER, saveProposal, type ProposalDraft,
} from '../src/rules';
import { sampleState } from '@keystone/core/sample';

/** Nov 2, 2026, 10:00 in Manila, as the end-to-end tests. */
const at = (who?: Member): Ctx => ({ now: () => new Date(2026, 10, 2, 10, 0), ...(who && { who }) });
const jean: Member = { uid: 'hr-1', name: 'Jean Ramos', role: 'staff', grants: ['proposals'] };
const ana: Member = { uid: 'mk-1', name: 'Ana Cruz', role: 'staff', grants: ['proposals'] };
const ceo: Member = { uid: 'owner-1', name: 'Mark Reyes', role: 'owner' };
const local = at();

/** A Requests for Funds stand-in: numbers RF-2026-0001 on, keeps what it was asked, and answers as `answer` says. */
function fakeFunds(answer: Record<string, string> = {}) {
  const asked: FundsAsk[] = [];

  const funds: FundRequests = {
    file: (s, ask, ctx) => {
      asked.push(ask);
      const no = `RF-2026-${String(asked.length).padStart(4, '0')}`;

      return { state: logged(s, 'RF', `${no} filed by ${ask.requester}.`, ctx), record: { no }, message: `${no} sent to the CEO for approval.` };
    },
    standing: (_s, no) => (no in answer ? { status: answer[no], tone: answer[no] === 'Declined' ? 'bad' : 'warn' } : { status: 'Pending', tone: 'warn' }),
  };

  return { funds, asked };
}

const typed = (extra: Partial<ProposalDraft> = {}): ProposalDraft => ({
  ...newProposal(local), title: 'Team building', purpose: 'A day out for the staff, before the busy season.', plan: 'Saturday, Nov 21, at a resort in Laguna.',
  lines: [lineDraft({ desc: 'Venue', amount: '15,000' }), lineDraft(), lineDraft({ desc: 'Food', amount: '7,500.50' })], when: 'date', by: '2026-11-20', preparedBy: 'Jean Ramos', ...extra,
});

/** One proposal each by Jean and by Ana, as the CEO's Keystone holds them. */
function written(funds?: FundRequests): TerminalState {
  const s = saveProposal(sampleState(), typed(), at(jean), funds).state;

  return saveProposal(s, typed({ title: 'Marketing booth', purpose: 'The property expo.' }), at(ana), funds).state;
}

describe('what the CEO gives', () => {
  it('is worded, kept under its own field, and a staff member\'s own', () => {
    expect(grantProblem(PROPOSER)).toBeNull();
    expect(PROPOSER.field).toBe('proposals');
    expect(PROPOSER.personal).toBe(true);
  });
});

describe('proposals in the cloud', () => {
  it('uses the collection and fields firestore.rules is checked against, read only by their author', () => {
    expect(new Map(Object.entries(CLOUD_LAYOUT.own)).get(proposalDocuments.collection)).toEqual({ fields: proposalDocuments.fields });
    expect(proposalDocuments.readBy).toBe('uid');
  });
});

describe('writing a proposal', () => {
  it('saves one, numbered, with its budget and its author, and logs only its number', () => {
    const out = saveProposal(sampleState(), typed(), at(jean), undefined);

    expect(out.record).toEqual({
      no: 'BP-2026-0001', date: '2026-11-02', title: 'Team building', purpose: 'A day out for the staff, before the busy season.', plan: 'Saturday, Nov 21, at a resort in Laguna.',
      lines: [{ desc: 'Venue', amt: 15000 }, { desc: 'Food', amt: 7500.5 }], amount: 22500.5, by: '2026-11-20', preparedBy: 'Jean Ramos', uid: 'hr-1',
    });
    expect(out.message).toBe('BP-2026-0001 saved. Ask for its budget when it is ready.');
    expect(out.state.log[0]).toMatchObject({ mod: 'BP', text: 'BP-2026-0001 written by Jean Ramos.', by: 'Jean Ramos' });
    expect(nextProposalNo(out.state, local)).toBe('BP-2026-0002');
  });

  it('refuses one missing what the CEO needs, naming the field', () => {
    const s = sampleState();

    expect(refusalOf(() => saveProposal(s, typed({ title: ' ' }), local, undefined))).toEqual({ error: 'Give the proposal a title.', fields: ['title'] });
    expect(refusalOf(() => saveProposal(s, typed({ purpose: '' }), local, undefined))).toEqual({ error: 'Say what it is for and why it is needed.', fields: ['purpose'] });
    expect(refusalOf(() => saveProposal(s, typed({ lines: [lineDraft()] }), local, undefined))).toEqual({ error: 'List the budget, each line with its amount.', fields: ['lines.0.desc'] });
    expect(refusalOf(() => saveProposal(s, typed({ lines: [lineDraft({ desc: 'Venue' })] }), local, undefined))).toEqual({ error: 'Enter the amount for budget line 1, Venue.', fields: ['lines.0.amount'] });
    expect(refusalOf(() => saveProposal(s, typed({ by: '' }), local, undefined))).toEqual({ error: 'Choose the date the money is needed by, or as soon as possible.', fields: ['by'] });
    expect(refusalOf(() => saveProposal(s, typed({ preparedBy: '' }), local, undefined))).toEqual({ error: 'Enter your name, so the CEO knows who prepared it.', fields: ['preparedBy'] });
  });

  it('shows each member only their own, and saves changes only for its author', () => {
    const s = written();

    expect(proposalsOf(s, at(jean)).map((p) => p.title)).toEqual(['Team building']);
    expect(proposalsOf(s, at(ana)).map((p) => p.title)).toEqual(['Marketing booth']);
    // Nobody signs in on this computer: whoever is there wrote them all.
    expect(proposalsOf(s, local)).toHaveLength(2);

    const jeans = proposalOf(s, 'BP-2026-0001')!;

    expect(refusalOf(() => saveProposal(s, { ...proposalDraftOf(jeans), title: 'Mine now' }, at(ana), undefined))?.error).toBe('Only Jean Ramos can change BP-2026-0001.');
    expect(saveProposal(s, { ...proposalDraftOf(jeans), when: 'asap' }, at(jean), undefined).record).toMatchObject({ no: 'BP-2026-0001', by: '', uid: 'hr-1' });
  });

  it('keeps drafts of what was typed, and previews the paper as it is typed', () => {
    expect(proposalDraftBlank(newProposal(local))).toBe(true);
    expect(proposalDraftBlank(typed())).toBe(false);
    expect(proposalDraftFrom(at(jean), { title: 'Half done' })).toMatchObject({ title: 'Half done', preparedBy: 'Jean Ramos', when: 'asap' });
    expect(proposalPreview(sampleState(), typed({ lines: [lineDraft({ desc: 'Venue' })] }), at(jean))).toMatchObject({ no: 'BP-2026-0001', amount: 0, lines: [{ desc: 'Venue', amt: 0 }], preparedBy: 'Jean Ramos' });
  });
});

describe('asking for its budget', () => {
  it('files a request for funds through Requests for Funds, and follows it', () => {
    const { funds, asked } = fakeFunds();
    const out = askForFunds(written(), 'BP-2026-0001', at(jean), funds);

    expect(asked).toEqual([{ purpose: 'Team building (budget proposal BP-2026-0001)', lines: [{ desc: 'Venue', amt: 15000 }, { desc: 'Food', amt: 7500.5 }], by: '2026-11-20', requester: 'Jean Ramos' }]);
    expect(out.record.request).toBe('RF-2026-0001');
    expect(out.message).toBe('RF-2026-0001 sent to the CEO for approval, for BP-2026-0001.');
    expect(out.state.log.slice(0, 2).map((e) => e.text)).toEqual(['BP-2026-0001 asked for its budget in RF-2026-0001.', 'RF-2026-0001 filed by Jean Ramos.']);
    expect(proposalStanding(out.state, out.record, funds)).toEqual({ status: 'Pending', tone: 'warn' });
    expect(proposalsLine(out.state, at(jean), funds)).toBe('1 proposal for ₱22,500.50; 1 asked for, 1 waiting for the CEO.');
  });

  it('locks it while its request is alive, and asks again once that is declined', () => {
    const { funds } = fakeFunds();
    const s = askForFunds(written(), 'BP-2026-0001', at(jean), funds).state;
    const p = proposalOf(s, 'BP-2026-0001')!;

    expect(proposalLock(s, p, at(jean), funds)).toBe('BP-2026-0001 asked for its budget in RF-2026-0001, so it can no longer be changed.');
    expect(askRefusal(s, p, at(jean), funds)).toBe('BP-2026-0001\'s budget was asked for in RF-2026-0001.');

    const declined = fakeFunds({ 'RF-2026-0001': 'Declined' }).funds;

    expect(proposalLock(s, p, at(jean), declined)).toBeNull();
    expect(askRefusal(s, p, at(jean), declined)).toBeNull();
  });

  it('cannot without Requests for Funds, or for someone else\'s proposal; the proposal still says it was asked', () => {
    const s = written();
    const jeans = proposalOf(s, 'BP-2026-0001')!;

    expect(askRefusal(s, jeans, at(jean), undefined)).toBe('Requests for Funds is not installed, so the budget cannot be asked for from here.');
    expect(refusalOf(() => askForFunds(s, 'BP-2026-0001', at(ana), fakeFunds().funds))?.error).toBe('Only Jean Ramos can ask for BP-2026-0001\'s budget.');
    expect(proposalStanding(s, { ...jeans, request: 'RF-2026-0007' }, undefined)).toEqual({ status: 'Funds asked', tone: 'neutral' });
    expect(proposalStanding(s, jeans, undefined)).toEqual({ status: 'Proposed', tone: 'neutral' });
  });
});

describe('deleting a proposal', () => {
  it('deletes the author\'s own, and never gives its number out again', () => {
    const s = written();
    const out = deleteProposal(s, 'BP-2026-0002', at(ana));

    expect(proposalOf(out.state, 'BP-2026-0002')).toBeUndefined();
    expect(nextProposalNo(out.state, local)).toBe('BP-2026-0003');
    expect(refusalOf(() => deleteProposal(s, 'BP-2026-0001', at(ana)))?.error).toBe('Only Jean Ramos can delete BP-2026-0001.');
    // The CEO's Keystone holds everyone's, but deletes none of them: the screen is never theirs.
    expect(refusalOf(() => deleteProposal(s, 'BP-2026-0001', at(ceo)))?.error).toBe('Only Jean Ramos can delete BP-2026-0001.');
  });

  it('reads a damaged or older record as what it can', () => {
    const s = withModuleData(sampleState(), 'proposals', { proposals: [{ no: 'BP-2026-0009', title: 7, lines: 'x' }], last: 3 });

    expect(proposalsOf(s, local)).toEqual([{ no: 'BP-2026-0009', date: '', title: '', purpose: '', plan: '', lines: [], amount: 0, by: '', preparedBy: '' }]);
  });
});
