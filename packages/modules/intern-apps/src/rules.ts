import { today, type Ctx, type InternWaiting, type TerminalState, type WaitingItem } from '@keystone/core';

// What the interns' apps bring to Keystone's own screens (docs/adr/0088), from the short lists they share
// (`ctx.interns`). Names and counts only; nothing here is kept in the records.

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Its number on a card: the ID number, or their record's in Onboard while they have none. */
const cardNo = (i: InternWaiting) => i.idNo || `Intern ${i.id}`;

const waiting = (ctx: Ctx) => ctx.interns?.onboard?.waiting ?? [];

/** What an intern sent that HR has not looked at or checked. */
const said = (i: InternWaiting) => [i.papers && `${count(i.papers, 'new paper')}`, i.checks && `${i.checks} to check`].filter(Boolean).join(', ');

export const onboardWaiting = (_: TerminalState, ctx: Ctx): WaitingItem[] => waiting(ctx).filter((i) => i.papers || i.checks)
  .map((i) => ({ no: cardNo(i), who: `${i.name} · Onboard`, amount: null, status: said(i), tone: 'warn', rank: 1 }));

export const certifyWaiting = (_: TerminalState, ctx: Ctx): WaitingItem[] => waiting(ctx).filter((i) => i.certificate)
  .map((i) => ({ no: cardNo(i), who: `${i.name} · Certify`, amount: null, status: 'Certificate ready', tone: 'good', rank: 1 }));

/** The intern a waiting card is about. */
export const waitingFor = (ctx: Ctx, no: string) => waiting(ctx).find((i) => cardNo(i) === no);

/** An intern's page in Onboard, on the tab that has what waits: answers and reviews are on OJT details. */
export const recordAt = (i: { id: number; papers?: number; checks?: number }) => `/onboard/interns/${i.id}${i.checks && !i.papers ? '?tab=hours' : ''}`;

/** The interns by name, for Go to a screen. */
export const internsFound = (_: TerminalState, ctx: Ctx) => (ctx.interns?.onboard?.current ?? [])
  .map((i) => ({ id: String(i.id), label: i.name, also: `intern ${i.idNo}` }));

export const onboardStat = (_: TerminalState, ctx: Ctx): [string, string] => (ctx.interns?.onboard ? ['Current interns', String(ctx.interns.onboard.current.length)] : ['', '']);

/** Said only of today: yesterday's count is no news. */
export const progressStat = (_: TerminalState, ctx: Ctx): [string, string] => {
  const p = ctx.interns?.progress;

  return p?.date === today(ctx) ? ['In today', `${p.present} of ${p.of}`] : ['', ''];
};

export const certifyStat = (s: TerminalState, ctx: Ctx): [string, string] => (ctx.interns?.onboard ? ['Ready to make', String(certifyWaiting(s, ctx).length)] : ['', '']);

