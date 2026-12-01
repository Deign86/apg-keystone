import {
  count, isISODate, isJsonObject, jsonNumber, jsonObjects, jsonText, KeystoneError, lineDraft, lineDraftOf, linesBlank, linesFromDraft, logged, moduleData,
  newestFirst, nextNumber, parseAmount, peso, rememberedLines, shortDate, signerOf, sumCentavos, thisYear, today, toCentavos, toPesos, withModuleData,
  type Centavos, type Change, type Ctx, type Editing, type FundRequests, type FundsStanding, type ISODate, type LineDraft, type MemberGrant, type RecordDocuments,
  type RememberedLine, type TerminalState,
} from '@keystone/core';

// Budget Proposals (docs/adr/0059): a staff member's own proposals, written for the CEO, each with what it is for, the
// plan, and the budget it needs, to print or save as a PDF. A proposal asks for its budget through Requests for Funds
// (SERVICES.fundRequests), and follows that request there. The screen is given to a member by the CEO, in User
// Accounts; a member reads only their own proposals, which firestore.rules hold apart from every other member's.

/** This module's id, written once: its route, its ModuleDef.id, its key under state.ext and its draft key. */
export const ID = 'proposals';

/** The tag its activity-log lines carry. */
export const TAG = 'BP';

/** What the CEO gives a member, in User Accounts, so the screen opens for them, kept as `proposals: true` on their member. */
export const PROPOSER: MemberGrant = {
  field: 'proposals',
  label: 'Budget Proposals',
  as: 'a Budget Proposals user',
  opens: 'Budget Proposals',
  asks: {
    give: (who) => `${who} will see Budget Proposals in Keystone, to write proposals of their own and ask for their budgets through Requests for Funds. Their proposals are theirs: nobody else's Keystone shows them.`,
    take: (who) => `${who} will no longer see Budget Proposals. The proposals they wrote stay with the records, and come back if you give it again.`,
  },
  personal: true,
};

/** One budget line: what it is, and its amount in pesos. */
export type BudgetLine = { desc: string; amt: number };

export interface Proposal {
  /** "BP-2026-0001". */
  no: string;
  /** When it was first saved. */
  date: ISODate;
  title: string;
  /** Why: the need, and what it will do for the company. */
  purpose: string;
  /** How: the activities, the schedule, who is involved. Optional. */
  plan: string;
  lines: BudgetLine[];
  /** The budget's total, in pesos. */
  amount: number;
  /** The date the money is needed by, or '' for as soon as possible. */
  by: string;
  /** Who prepared it: the signed-in member's signature or name, or the name typed where nobody signs in. */
  preparedBy: string;
  /** The member who wrote it. Absent where nobody signs in. */
  uid?: string;
  /** The request for funds that asked for its budget: "RF-2026-0012". */
  request?: string;
}

interface ProposalsData {
  proposals: Proposal[];
  /** The last number given out, so a number is never given twice, whoever's proposals a member reads. */
  last: string;
}

/**
 * In the cloud each proposal is its own document (keystone/apg/bp/{no}), with its author's uid beside it. A member is
 * sent only their own; firestore.rules refuse them anyone else's. Locally nothing changes.
 */
export const proposalDocuments: RecordDocuments = { collection: 'bp', list: 'proposals', key: 'no', fields: ['uid'], readBy: 'uid' };

function dataOf(s: TerminalState): ProposalsData {
  const raw = moduleData(s, ID);

  if (!isJsonObject(raw)) return { proposals: [], last: '' };

  const proposals = jsonObjects(raw.proposals).map((r): Proposal => {
    const p: Proposal = {
      no: jsonText(r.no), date: jsonText(r.date), title: jsonText(r.title), purpose: jsonText(r.purpose), plan: jsonText(r.plan),
      lines: jsonObjects(r.lines).map((l) => ({ desc: jsonText(l.desc), amt: jsonNumber(l.amt) })), amount: jsonNumber(r.amount),
      by: jsonText(r.by), preparedBy: jsonText(r.preparedBy),
    };

    if (jsonText(r.uid)) p.uid = jsonText(r.uid);

    if (jsonText(r.request)) p.request = jsonText(r.request);

    return p;
  });

  return { proposals, last: jsonText(raw.last) };
}

const saved = (s: TerminalState, data: ProposalsData) => withModuleData(s, ID, {
  proposals: data.proposals.map((p) => ({ ...p, lines: p.lines.map((l) => ({ ...l })) })),
  last: data.last,
});

/** Whether this person wrote the proposal: always true locally, where nobody signs in. */
const wroteIt = (p: Proposal, ctx: Ctx) => !ctx.who || p.uid === ctx.who.uid;

/** This person's proposals, newest first. A CEO's Keystone reads everyone's; the screen shows only their own. */
export const proposalsOf = (s: TerminalState, ctx: Ctx) => newestFirst(dataOf(s).proposals.filter((p) => wroteIt(p, ctx)));

export const proposalOf = (s: TerminalState, no: string) => dataOf(s).proposals.find((p) => p.no === no);

export const proposalTotal = (p: Pick<Proposal, 'amount'>): Centavos => toCentavos(p.amount);

/** "Jan 15, 2027", or "As soon as possible". */
export const neededBy = (p: Pick<Proposal, 'by'>) => (p.by ? shortDate(p.by) : 'As soon as possible');

/** The next number after the highest given out, this year: "BP-2026-0004". */
export function nextProposalNo(s: TerminalState, ctx: Ctx): string {
  const data = dataOf(s);

  return nextNumber([data.last, ...data.proposals.map((p) => p.no)].filter((no) => no.startsWith(`BP-${thisYear(ctx)}-`)), `BP-${thisYear(ctx)}-`);
}

// ---------- where a proposal stands ----------

/** Where a proposal stands: "Proposed" until its budget is asked for, then where its request for funds stands. */
export function proposalStanding(s: TerminalState, p: Proposal, funds: FundRequests | undefined): FundsStanding {
  if (!p.request) return { status: 'Proposed', tone: 'neutral' };

  // Without Requests for Funds, or with the request deleted there, all that is known is that it was asked for.
  return funds?.standing(s, p.request) ?? { status: 'Funds asked', tone: 'neutral' };
}

/** A request still alive: waiting, approved or paid. A declined or withdrawn one can be asked again. */
const settled = (st: FundsStanding) => st.status === 'Declined' || st.status === 'Withdrawn';

/** Why this person cannot change the proposal, or null while they may. */
export function proposalLock(s: TerminalState, p: Proposal, ctx: Ctx, funds: FundRequests | undefined): string | null {
  if (!wroteIt(p, ctx)) return `Only ${p.preparedBy || 'the person who wrote it'} can change ${p.no}.`;

  if (p.request && !settled(proposalStanding(s, p, funds))) return `${p.no} asked for its budget in ${p.request}, so it can no longer be changed.`;

  return null;
}

/** Why its budget cannot be asked for now, or null when it can. */
export function askRefusal(s: TerminalState, p: Proposal, ctx: Ctx, funds: FundRequests | undefined): string | null {
  if (!funds) return 'Requests for Funds is not installed, so the budget cannot be asked for from here.';

  if (!wroteIt(p, ctx)) return `Only ${p.preparedBy || 'the person who wrote it'} can ask for ${p.no}'s budget.`;

  if (p.request && !settled(proposalStanding(s, p, funds))) return `${p.no}'s budget was asked for in ${p.request}.`;

  return null;
}

// ---------- the form ----------

export interface ProposalDraft extends Editing {
  title: string;
  purpose: string;
  plan: string;
  lines: LineDraft[];
  /** As soon as possible, or by the date in `by`. */
  when: 'asap' | 'date';
  by: string;
  /** Who prepared it, typed where nobody signs in. */
  preparedBy: string;
}

export const newProposal = (ctx: Ctx): ProposalDraft => ({ title: '', purpose: '', plan: '', lines: [lineDraft()], when: 'asap', by: '', preparedBy: signerOf(ctx) ?? '' });

export const proposalDraftOf = (p: Proposal): ProposalDraft => ({
  editing: p.no, title: p.title, purpose: p.purpose, plan: p.plan, lines: p.lines.map(lineDraftOf), when: p.by ? 'date' : 'asap', by: p.by, preparedBy: p.preparedBy,
});

/** A saved draft back in the form (docs/adr/0041): over a new proposal, with its lines as typed. */
export const proposalDraftFrom = (ctx: Ctx, d: Partial<ProposalDraft>): ProposalDraft => ({ ...newProposal(ctx), ...d, lines: linesFromDraft(d.lines) });

/** Nothing typed worth keeping as a draft: a new proposal with no title, purpose, plan or budget line. */
export const proposalDraftBlank = (d: ProposalDraft) => !d.editing && !d.title.trim() && !d.purpose.trim() && !d.plan.trim() && linesBlank(d.lines);

/** The budget as typed, each line with its amount; a line left blank is dropped. */
function budgetTyped(lines: LineDraft[]): BudgetLine[] {
  const budget = lines.flatMap((l, i) => {
    const desc = l.desc.trim();
    const amount = parseAmount(l.amount) ?? 0;

    if (!desc && !l.amount.trim()) return [];

    if (!desc) throw new KeystoneError(`Say what budget line ${i + 1} is for.`, `lines.${i}.desc`);

    if (amount <= 0) throw new KeystoneError(`Enter the amount for budget line ${i + 1}, ${desc}.`, `lines.${i}.amount`);

    return [{ desc, amt: toPesos(amount) }];
  });

  if (!budget.length) throw new KeystoneError('List the budget, each line with its amount.', 'lines.0.desc');

  return budget;
}

/** The proposal as the form shows it now, for the paper's preview: nothing checked, a line shown as far as it goes. */
export function proposalPreview(s: TerminalState, d: ProposalDraft, ctx: Ctx): Proposal {
  const original = d.editing ? proposalOf(s, d.editing) : undefined;

  const lines = d.lines.flatMap((l) => {
    const amt = toPesos(parseAmount(l.amount) ?? 0);

    return l.desc.trim() || amt ? [{ desc: l.desc.trim(), amt }] : [];
  });

  return {
    no: original?.no ?? nextProposalNo(s, ctx), date: original?.date ?? today(ctx), title: d.title.trim(), purpose: d.purpose.trim(), plan: d.plan.trim(), lines,
    amount: toPesos(sumCentavos(lines, (l) => toCentavos(l.amt))), by: d.when === 'date' ? d.by : '', preparedBy: signerOf(ctx) ?? d.preparedBy.trim(),
    ...(original?.request && { request: original.request }),
  };
}

/**
 * Saves a new proposal, or changes to one still open to change. The activity log, which every member reads, names the
 * proposal and who saved it, never what it is for or how much.
 */
export function saveProposal(s: TerminalState, d: ProposalDraft, ctx: Ctx, funds: FundRequests | undefined): Change<Proposal> {
  const title = d.title.trim();
  const purpose = d.purpose.trim();
  const preparedBy = signerOf(ctx) ?? d.preparedBy.trim();

  if (!title) throw new KeystoneError('Give the proposal a title.', 'title');

  if (!purpose) throw new KeystoneError('Say what it is for and why it is needed.', 'purpose');
  const lines = budgetTyped(d.lines);

  if (d.when === 'date' && !isISODate(d.by)) throw new KeystoneError('Choose the date the money is needed by, or as soon as possible.', 'by');

  if (!preparedBy) throw new KeystoneError('Enter your name, so the CEO knows who prepared it.', 'preparedBy');

  const data = dataOf(s);
  const fields = { title, purpose, plan: d.plan.trim(), lines, amount: toPesos(sumCentavos(lines, (l) => toCentavos(l.amt))), by: d.when === 'date' ? d.by : '' };
  const original = d.editing ? data.proposals.find((p) => p.no === d.editing) : undefined;

  if (d.editing && !original) throw new KeystoneError(`${d.editing} is no longer among your proposals.`);

  if (original) {
    const lock = proposalLock(s, original, ctx, funds);

    if (lock) throw new KeystoneError(lock);
    const updated: Proposal = { ...original, ...fields, ...(!ctx.who && { preparedBy }) };

    return {
      state: logged(saved(s, { ...data, proposals: data.proposals.map((p) => (p.no === original.no ? updated : p)) }), TAG, `${original.no} edited by ${preparedBy}.`, ctx),
      record: updated, message: `${original.no} saved.`,
    };
  }

  const proposal: Proposal = { no: nextProposalNo(s, ctx), date: today(ctx), ...fields, preparedBy };

  if (ctx.who) proposal.uid = ctx.who.uid;

  return {
    state: logged(saved(s, { proposals: [...data.proposals, proposal], last: proposal.no }), TAG, `${proposal.no} written by ${preparedBy}.`, ctx),
    record: proposal, message: `${proposal.no} saved. Ask for its budget when it is ready.`,
  };
}

/**
 * Asks for a proposal's budget: files a request for funds through Requests for Funds (`funds`), for its title and
 * budget lines by the date it needs them, and keeps the request's number on the proposal to follow it. The request is
 * read by every member there (docs/adr/0051); the proposal itself stays its author's.
 */
export function askForFunds(s: TerminalState, no: string, ctx: Ctx, funds: FundRequests | undefined): Change<Proposal> {
  const data = dataOf(s);
  const p = data.proposals.find((x) => x.no === no);

  if (!p) throw new KeystoneError(`${no} is no longer among your proposals.`);
  const refusal = askRefusal(s, p, ctx, funds);

  if (refusal || !funds) throw new KeystoneError(refusal ?? '');
  const filed = funds.file(s, { purpose: `${p.title} (budget proposal ${p.no})`, lines: p.lines, ...(p.by && { by: p.by }), requester: p.preparedBy }, ctx);
  const updated: Proposal = { ...p, request: filed.record.no };
  const after = dataOf(filed.state);

  return {
    state: logged(saved(filed.state, { ...after, proposals: after.proposals.map((x) => (x.no === no ? updated : x)) }), TAG, `${no} asked for its budget in ${filed.record.no}.`, ctx),
    record: updated, message: `${filed.record.no} sent to the CEO for approval, for ${p.no}.`,
  };
}

/** A proposal number's serial, as numbering counts it: 4 for BP-2026-0004. */
const serialOf = (no: string) => Number(/(\d+)$/.exec(no)?.[1] ?? 0);

/** Deletes a proposal of one's own. A request for funds it asked for stays in Requests for Funds. */
export function deleteProposal(s: TerminalState, no: string, ctx: Ctx): Change<Proposal> {
  const data = dataOf(s);
  const p = data.proposals.find((x) => x.no === no);

  if (!p) throw new KeystoneError(`${no} is no longer among your proposals.`);

  if (!wroteIt(p, ctx)) throw new KeystoneError(`Only ${p.preparedBy || 'the person who wrote it'} can delete ${p.no}.`);
  // The highest number given out stays the last, so the next proposal never takes a deleted one's number.
  const last = [data.last, ...data.proposals.map((x) => x.no)].reduce((a, b) => (serialOf(b) > serialOf(a) ? b : a), '');

  return {
    state: logged(saved(s, { proposals: data.proposals.filter((x) => x.no !== no), last }), TAG, `${no} deleted by ${ctx.who?.name ?? p.preparedBy}.`, ctx),
    record: p, message: `${no} deleted.`,
  };
}

// ---------- what it says ----------

/** The budget lines this person gave before, for the form to offer again (docs/adr/0053). */
export const rememberedBudget = (s: TerminalState, ctx: Ctx): RememberedLine[] => rememberedLines(proposalsOf(s, ctx).flatMap((p) => p.lines));

/** The sentence under the title: how many, how many asked for, and the total of those still open. */
export function proposalsLine(s: TerminalState, ctx: Ctx, funds: FundRequests | undefined): string {
  const mine = proposalsOf(s, ctx);

  if (!mine.length) return 'No proposals yet. Write one, print it for the CEO, and ask for its budget here.';
  const asked = mine.filter((p) => p.request);
  const waiting = asked.filter((p) => proposalStanding(s, p, funds).status === 'Pending');
  const total = sumCentavos(mine, proposalTotal);

  return `${count(mine.length, 'proposal')} for ${peso(total)}; ${asked.length} asked for${waiting.length ? `, ${waiting.length} waiting for the CEO` : ''}.`;
}
