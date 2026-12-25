import { describe, expect, it, vi } from 'vitest';
import { emptyState, onboardSharedFrom, progressSharedFrom, SERVICES, type Ctx, type InternsShared, type ServiceProviders } from '@keystone/core';
import type { ModuleApp } from '@keystone/kit';
import { internAppsModules } from '../src';
import { certifyWaiting, onboardWaiting, progressStat } from '../src/rules';

const s = emptyState();

const interns: InternsShared = {
  onboard: onboardSharedFrom({
    current: [{ id: 1, employeeId: 'APG-2026-101', fullName: 'Juan Dela Cruz' }, { id: 2, employeeId: '', fullName: 'Maria Bautista' }],
    waiting: [
      { id: 1, employeeId: 'APG-2026-101', fullName: 'Juan Dela Cruz', papers: 0, checks: 1, certificate: true },
      { id: 2, employeeId: '', fullName: 'Maria Bautista', papers: 2, checks: 1, certificate: false },
    ],
  }),
  progress: { date: '2026-12-22', present: 3, of: 5 },
};

const ctx: Ctx = { now: () => new Date(2026, 11, 22, 9, 41), interns };
const [onboard, , certify] = internAppsModules;

const app = () => {
  const open = vi.fn();
  const platform: ServiceProviders = { [SERVICES.internApps]: { open } };
  const asked: ModuleApp = { ctx, state: s, go: () => {}, has: () => true, setDraft: () => {}, service: (name) => platform[name] };

  return { asked, open };
};

describe('what waits in the interns’ apps', () => {
  it('is a card for each intern, with counts and a name and nothing of their papers', () => {
    expect(onboardWaiting(s, ctx)).toEqual([
      { no: 'APG-2026-101', who: 'Juan Dela Cruz · Onboard', amount: null, status: '1 to check', tone: 'warn', rank: 1 },
      { no: 'Intern 2', who: 'Maria Bautista · Onboard', amount: null, status: '2 new papers, 1 to check', tone: 'warn', rank: 1 },
    ]);
    expect(certifyWaiting(s, ctx).map((w) => [w.no, w.status])).toEqual([['APG-2026-101', 'Certificate ready']]);
  });

  it('opens that intern’s own page, on the tab that has it', () => {
    const { asked, open } = app();

    onboard.openWaiting?.('Intern 2', asked);
    onboard.openWaiting?.('APG-2026-101', asked);
    certify.openWaiting?.('APG-2026-101', asked);
    onboard.openFound?.('2', asked);
    // Looked at by someone else meanwhile: the list instead.
    onboard.openWaiting?.('APG-2026-999', asked);
    expect(open.mock.calls.flat()).toEqual(['/onboard/interns/2', '/onboard/interns/1?tab=hours', '/certify/interns/1/completion', '/onboard/interns/2', '/onboard']);
  });

  it('is nothing where the apps share nothing, or not with this member', () => {
    for (const m of internAppsModules) {
      expect(m.waiting?.(s, { now: ctx.now }) ?? []).toEqual([]);
      expect(m.stat?.(s, { now: ctx.now }, [])).toEqual(['', '']);
    }
  });
});

describe('the figures on Home', () => {
  it('say how many are in only on the day it was counted', () => {
    expect(progressStat(s, ctx)).toEqual(['In today', '3 of 5']);
    expect(progressStat(s, { ...ctx, now: () => new Date(2026, 11, 23, 8, 0) })).toEqual(['', '']);
    expect(onboard.stat?.(s, ctx, [])).toEqual(['Current interns', '2']);
  });
});

describe('the lists as the cloud holds them', () => {
  it('are read leniently: anything else is left out', () => {
    expect(onboardSharedFrom(undefined)).toBeUndefined();
    expect(onboardSharedFrom({ current: 'x', waiting: [null, { id: 3 }, { id: 4, fullName: 'Ana Cruz', papers: -2, certificate: 'yes' }] })).toEqual({
      current: [], waiting: [{ id: 4, idNo: '', name: 'Ana Cruz', papers: 0, checks: 0, certificate: false }],
    });
    expect(progressSharedFrom({ present: 3 })).toBeUndefined();
  });
});
