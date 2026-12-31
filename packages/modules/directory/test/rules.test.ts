import { describe, expect, it } from 'vitest';
import { directoryDraftOf, saveDirectoryRecord, type Ctx, type KeptFile, type TerminalState } from '@keystone/core';
import { sampleState } from '@keystone/core/sample';
import { refusalOf } from '@keystone/kit/testing';
import {
  addPaper, canRenew, clientStanding, contractsOf, contractStanding, directoryFinding, directoryWaiting, filesOf, newContract, papersOf, paperStanding, removeContract, removePaper, renewalOf, saveContract,
  type ContractDraft,
} from '../src/rules';

const ctx: Ctx = { now: () => new Date(2026, 10, 2, 10, 0) };
const file = (path: string): KeptFile => ({ path, name: 'signed.pdf', type: 'application/pdf', size: 1000, at: '2026-11-02T02:00:00.000Z', by: '' });
const novatek = (s: TerminalState) => s.dir.find((d) => d.code === 'C-001')!;
const add = (s: TerminalState, from: string, until: string, what = 'Virtual Office', kept?: KeptFile) => saveContract(s, 'C-001', { what, from, until, note: '' }, kept, ctx).state;

describe('a client’s contracts', () => {
  it('stand by their dates, to the day', () => {
    const at = (from: string, until: string) => {
      const d = novatek(add(sampleState(), from, until));

      return contractStanding(d, contractsOf(d)[0], ctx).status;
    };

    expect(at('2026-11-03', '2027-11-02')).toBe('Not started');
    expect(at('2026-11-02', '2027-11-01')).toBe('Active');
    expect(at('2026-01-01', '2026-12-03')).toBe('Active');
    expect(at('2026-01-01', '2026-12-02')).toBe('Ends soon');
    expect(at('2025-11-03', '2026-11-02')).toBe('Ends soon');
    expect(at('2025-11-02', '2026-11-01')).toBe('Ended');
    expect(at('2020-01-01', '')).toBe('Active');
  });

  it('say nothing of one about to end once it is renewed, and name the day the client’s last one ends', () => {
    const ending = add(sampleState(), '2025-12-01', '2026-11-30');

    expect(clientStanding(novatek(sampleState()), ctx)).toEqual({ status: 'No contract', tone: 'neutral' });
    expect(clientStanding(novatek(ending), ctx)).toEqual({ status: 'Ends soon', tone: 'warn', until: '2026-11-30' });
    expect(directoryFinding(ending, ctx)?.text).toBe('Novatek BPO Solutions Inc.’s Virtual Office contract ends Nov 30, 2026.');
    expect(directoryWaiting(ending, ctx)).toMatchObject([{ no: 'C-001', status: 'Ends soon', amount: null }]);

    const [c] = contractsOf(novatek(ending));

    expect(canRenew(novatek(ending), c)).toBe(true);
    expect(renewalOf(c, ctx)).toEqual({ what: 'Virtual Office', from: '2026-12-01', until: '2027-11-30', note: '' });
    const renewed = saveContract(ending, 'C-001', renewalOf(c, ctx), undefined, ctx).state;

    expect(canRenew(novatek(renewed), c)).toBe(false);
    expect(clientStanding(novatek(renewed), ctx).status).toBe('Active');
    expect(directoryFinding(renewed, ctx)).toBeNull();
    expect(directoryWaiting(renewed, ctx)).toEqual([]);
    // One for something else does not renew it.
    expect(clientStanding(novatek(add(ending, '2026-12-01', '2027-11-30', 'Office Lease')), ctx).status).toBe('Ends soon');
  });

  it('renew for as long as they ran in whole months, and otherwise leave the end to be entered', () => {
    const of = (from: string, until: string) => renewalOf({ id: '1', what: 'Lease', from, until }, ctx);

    expect(of('2026-05-15', '2026-11-14')).toMatchObject({ from: '2026-11-15', until: '2027-05-14' });
    expect(of('2026-05-15', '2026-11-20')).toMatchObject({ from: '2026-11-21', until: '' });
  });

  it('refuse one with no name, no start, or an end before its start, naming the field', () => {
    const s = sampleState();
    const save = (patch: Partial<ContractDraft>) => refusalOf(() => saveContract(s, 'C-001', { ...newContract(ctx), ...patch }, undefined, ctx));

    expect(save({ what: ' ' })?.fields).toEqual(['what']);
    expect(save({ from: '' })?.fields).toEqual(['from']);
    expect(save({ until: '2026-11-01' })).toEqual({ error: 'The contract ends before it starts.', fields: ['until'] });
    expect(refusalOf(() => saveContract(s, 'V-001', newContract(ctx), undefined, ctx))?.error).toMatch(/not a client/);
  });

  it('keep their signed copy when edited without another, and are logged', () => {
    const s = add(sampleState(), '2026-01-01', '2026-12-31', 'Virtual Office', file('directory/C-001/contract-a.pdf'));
    const [c] = contractsOf(novatek(s));
    const edited = saveContract(s, 'C-001', { editing: c.id, what: 'Virtual Office', from: '2026-01-01', until: '2027-12-31', note: 'Extended' }, undefined, ctx);

    expect(edited.record).toMatchObject({ id: c.id, until: '2027-12-31', note: 'Extended', file: c.file });
    expect(contractsOf(novatek(edited.state))).toHaveLength(1);
    expect(edited.state.log.map((l) => l.text)).toContain('C-001 Novatek BPO Solutions Inc.: Virtual Office contract updated, Jan 1, 2026 to Dec 31, 2027.');
    expect(contractsOf(novatek(removeContract(edited.state, 'C-001', c.id, ctx).state))).toEqual([]);
  });
});

describe('a client’s documents', () => {
  it('are added, say when they expire, and are removed', () => {
    const paper = (until: string) => addPaper(sampleState(), 'C-001', { what: 'Business Permit', until }, file('directory/C-001/document-a.pdf'), ctx);

    expect(paperStanding(paper('').record, ctx)).toBeNull();
    expect(paperStanding(paper('2026-12-31').record, ctx)).toBeNull();
    expect(paperStanding(paper('2026-12-02').record, ctx)?.status).toBe('Expires soon');
    expect(paperStanding(paper('2026-11-01').record, ctx)?.status).toBe('Expired');
    const { state } = paper('');

    expect(papersOf(novatek(removePaper(state, 'C-001', 'directory/C-001/document-a.pdf', ctx).state))).toEqual([]);
  });

  it('stay with the client, contracts too, when their details are edited', () => {
    const s = addPaper(add(sampleState(), '2026-01-01', '', 'Virtual Office', file('a.pdf')), 'C-001', { what: 'Valid ID', until: '' }, file('b.pdf'), ctx).state;
    const saved = saveDirectoryRecord(s, { ...directoryDraftOf(novatek(s)), attention: '', note: 'Mail is forwarded.' }, ctx).record;

    expect(filesOf(saved).map((f) => f.path)).toEqual(['a.pdf', 'b.pdf']);
    expect(saved.note).toBe('Mail is forwarded.');
    expect(saved).not.toHaveProperty('attention');
  });
});
