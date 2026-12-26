import type { Browser, WebApp } from '@e2e-dev/web';
import type { JsonObject } from '@keystone/core';
import { keepBeside } from './sample-records';

// Employees' days and pay as Timekeeping and Payroll save them (docs/adr/0090), put in the browser so a test starts on
// the screen it covers instead of typing them in first. The people are the sample records' and every amount is made up.

/** The sample records' employees, by directory code. */
export const JUAN = 'E-001';
export const ANGELICA = 'E-002';
export const RAFAEL = 'E-003';

/** A day someone came in on: 24-hour times, `out` empty while they are still in. `more` is how it was recorded. */
export const dayOf = (emp: string, date: string, timeIn: string, timeOut: string, more: JsonObject = {}): JsonObject =>
  ({ id: `${emp} ${date}`, emp, date, in: timeIn, out: timeOut, ot: 0, note: '', via: 'Card', ...more });

/** An employee's pay, with only a daily rate unless `more` says otherwise; the shares are the tables'. */
export const payOf = (emp: string, daily: number, more: JsonObject = {}): JsonObject => ({
  id: `setup ${emp}`, kind: 'setup', emp, empNo: '', daily, monthly: null, incentive: 0, housing: 0, special: 0,
  sss: null, philhealth: null, pagibig: null, advance: 0, bank: '', account: '', ...more,
});

export interface Kept {
  days?: JsonObject[];
  holidays?: JsonObject[];
  cards?: JsonObject[];
  pay?: JsonObject[];
}

/** Opens a screen ('payroll') on a Keystone that already holds these days, holidays, ID cards and pay. */
export async function openWith(app: WebApp, browser: Browser, screen: string, { days = [], holidays = [], cards = [], pay = [] }: Kept) {
  await app.open('/');
  await keepBeside(browser, {
    timekeeping: { days: [], holidays, cards, records: days },
    payroll: { setups: [], runs: [], records: pay },
  });
  // Another query loads the page again; a changed # alone would not.
  await app.open(`/?with-days#${screen}`);
}
