import { describe, expect, it } from 'vitest';
import { SERVICES } from '@keystone/core';
import { buildRegistry, findService, KeystoneStore } from '@keystone/kit';
import { connectors } from '../connectors';
import { builtInModules } from '../modules';
import { browserPlatform } from '../platform/browser';
import { sampleState, sampleText } from '@keystone/core/sample';

// Billing publishes the statement-payments service (packages/core/src/kernel/services.ts) for any part that settles
// statements from outside billing. Checked here against the parts that ship, with and without billing installed.

describe('the statement-payments service, as shipped', () => {
  it('is provided by billing under its published name, and lists the statements still open', async () => {
    const desk = findService(buildRegistry(builtInModules, connectors).modules, SERVICES.statementPayments);
    const store = await KeystoneStore.open({ ...browserPlatform, loadState: async () => sampleText, saveState: async () => {} });

    expect(desk).toBeDefined();
    expect(desk!.open(store.state).length).toBeGreaterThan(0);
  });

  it('is absent, not broken, without billing', () => {
    const r = buildRegistry(builtInModules.filter((m) => m.id !== 'billing'), connectors);

    expect(r.refused).toEqual([]);
    expect(findService(r.modules, SERVICES.statementPayments)).toBeUndefined();
  });
});

// Timekeeping publishes employee-attendance for payroll to price a cut-off. Payroll still installs without it and pays
// every weekday in full.

describe('the employee-attendance service, as shipped', () => {
  it('is provided by timekeeping under its published name, and counts a cut-off', async () => {
    const attendance = findService(buildRegistry(builtInModules, connectors).modules, SERVICES.employeeAttendance);
    const store = await KeystoneStore.open({ ...browserPlatform, loadState: async () => sampleText, saveState: async () => {} });

    expect(attendance).toBeDefined();
    expect(attendance!.tally(store.state, 'E-001', '2026-10-01', '2026-10-15', store.ctx)).toMatchObject({ scheduled: 11, worked: 0 });
  });

  it('is absent, not broken, without timekeeping, and payroll stays installed', () => {
    const r = buildRegistry(builtInModules.filter((m) => m.id !== 'timekeeping'), connectors);

    expect(r.refused).toEqual([]);
    expect(findService(r.modules, SERVICES.employeeAttendance)).toBeUndefined();
    expect(r.modules.map((m) => m.id)).toContain('payroll');
  });
});

// Bank Accounts publishes bank-accounts for a statement's "Pay into". Billing still installs without it, and its
// payment instructions are then only typed.

describe('the bank-accounts service, as shipped', () => {
  it('is provided by banks under its published name, and lists the saved accounts, none until one is saved', async () => {
    const banks = findService(buildRegistry(builtInModules, connectors).modules, SERVICES.bankAccounts);
    const store = await KeystoneStore.open({ ...browserPlatform, loadState: async () => null, saveState: async () => {} });

    expect(banks).toBeDefined();
    expect(banks!.accounts(store.state)).toEqual([]);
    expect(banks!.accounts(sampleState()).map(banks!.label)).toEqual(['BPI · 4011 0258 68']);
  });

  it('is absent, not broken, without banks, and billing stays installed', () => {
    const r = buildRegistry(builtInModules.filter((m) => m.id !== 'banks'), connectors);

    expect(r.refused).toEqual([]);
    expect(findService(r.modules, SERVICES.bankAccounts)).toBeUndefined();
    expect(r.modules.map((m) => m.id)).toContain('billing');
  });
});

// Excuse Letters publishes the company's departments for User Accounts to say who is in which (docs/adr/0108). Without it,
// User Accounts offers none.

describe('the departments service, as shipped', () => {
  it('is provided by excuses under its published name, and lists none until Letter settings name one', () => {
    const departments = findService(buildRegistry(builtInModules, connectors).modules, SERVICES.departments);

    expect(departments?.list(sampleState())).toEqual([]);
  });

  it('is absent, not broken, without excuses, and accounts stays installed', () => {
    const r = buildRegistry(builtInModules.filter((m) => m.id !== 'excuses'), connectors);

    expect(r.refused).toEqual([]);
    expect(findService(r.modules, SERVICES.departments)).toBeUndefined();
    expect(r.modules.map((m) => m.id)).toContain('accounts');
  });
});

// Check Vouchers publishes voucher-drafts for Requests for Funds to draft the check voucher of an approved request
// (docs/adr/0011). Funds still installs without it, and an approval then drafts nothing (src/test/funds.test.tsx).

describe('the voucher-drafts service, as shipped', () => {
  it('is provided by vouchers under its published name, and drafts a voucher For Approval', async () => {
    const drafts = findService(buildRegistry(builtInModules, connectors).modules, SERVICES.voucherDrafts);
    const store = await KeystoneStore.open({ ...browserPlatform, loadState: async () => sampleText, saveState: async () => {} });

    expect(drafts).toBeDefined();
    expect(drafts!.draft(store.state, { payee: 'V-002', amount: 48000, particulars: 'Christmas party (RF-2026-0001)' }, store.ctx).record)
      .toMatchObject({ no: '888001', payee: 'MANILA WATER COMPANY', address: 'MWSS Compound, Quezon City', status: 'For Approval', check: '' });
  });

  it('is absent, not broken, without vouchers, and funds stays installed', () => {
    const r = buildRegistry(builtInModules.filter((m) => m.id !== 'vouchers'), connectors);

    expect(r.refused).toEqual([]);
    expect(findService(r.modules, SERVICES.voucherDrafts)).toBeUndefined();
    expect(r.modules.map((m) => m.id)).toContain('funds');
  });
});

describe('the fund-requests service, as shipped', () => {
  it('is provided by funds under its published name, files a request For Approval and says where it stands', async () => {
    const requests = findService(buildRegistry(builtInModules, connectors).modules, SERVICES.fundRequests);
    const store = await KeystoneStore.open({ ...browserPlatform, loadState: async () => sampleText, saveState: async () => {} });

    expect(requests).toBeDefined();
    // Nobody signs in here and nothing was filed before, so a request starts paid by transfer, to no account yet.
    expect(() => requests!.file(store.state, { purpose: 'Team building (budget proposal BP-2026-0001)', lines: [{ desc: 'Venue', amt: 15000 }], requester: 'Ana Cruz' }, store.ctx))
      .toThrow('Save your bank account on My Profile, or file one request by bank transfer in Requests for Funds, so the money has an account to go to.');
    expect(requests!.standing(store.state, 'RF-2026-0001')).toBeUndefined();
  });

  it('is absent, not broken, without funds, and proposals stays installed', () => {
    const r = buildRegistry(builtInModules.filter((m) => m.id !== 'funds'), connectors);

    expect(r.refused).toEqual([]);
    expect(findService(r.modules, SERVICES.fundRequests)).toBeUndefined();
    expect(r.modules.map((m) => m.id)).toContain('proposals');
  });
});

// Interns publishes intern-roster for the Daily Progress Report to add the interns on OJT to a day. The Daily Progress
// Report still installs without it, and its interns are then typed.

describe('the intern-roster service, as shipped', () => {
  it('is provided by interns under its published name, and lists the interns on OJT, none until one is added', async () => {
    const roster = findService(buildRegistry(builtInModules, connectors).modules, SERVICES.internRoster);
    const store = await KeystoneStore.open({ ...browserPlatform, loadState: async () => null, saveState: async () => {} });

    expect(roster).toBeDefined();
    expect(roster!.onOjt(store.state)).toEqual([]);
  });

  it('is absent, not broken, without interns, and the Daily Progress Report stays installed', () => {
    const r = buildRegistry(builtInModules.filter((m) => m.id !== 'interns'), connectors);

    expect(r.refused).toEqual([]);
    expect(findService(r.modules, SERVICES.internRoster)).toBeUndefined();
    expect(r.modules.map((m) => m.id)).toContain('daily-progress');
  });
});

// Billing publishes client-billing for the Directory's client records (docs/adr/0100). The Directory still installs
// without it, and a client's record then says nothing of what they were billed.

describe('the client-billing service, as shipped', () => {
  it('is provided by billing under its published name, and lists the clients it billed', async () => {
    const billing = findService(buildRegistry(builtInModules, connectors).modules, SERVICES.clientBilling);
    const store = await KeystoneStore.open({ ...browserPlatform, loadState: async () => sampleText, saveState: async () => {} });

    expect(billing).toBeDefined();
    expect(billing!.clients(store.state).length).toBeGreaterThan(0);
  });

  it('is absent, not broken, without billing, and the directory stays installed', () => {
    const r = buildRegistry(builtInModules.filter((m) => m.id !== 'billing'), connectors);

    expect(r.refused).toEqual([]);
    expect(findService(r.modules, SERVICES.clientBilling)).toBeUndefined();
    expect(r.modules.map((m) => m.id)).toContain('directory');
  });
});

// Acknowledgement Receipts publishes issued-receipts for a billing statement to name the receipt for its payment
// (docs/adr/0110). Billing still installs without it, and a proof is then a file alone.

describe('the issued-receipts service, as shipped', () => {
  it('is provided by receipts under its published name, and lists the receipts issued, none until one is', () => {
    const receipts = findService(buildRegistry(builtInModules, connectors).modules, SERVICES.issuedReceipts);

    expect(receipts).toBeDefined();
    expect(receipts!.list(sampleState())).toEqual([]);
  });

  it('is absent, not broken, without receipts, and billing stays installed', () => {
    const r = buildRegistry(builtInModules.filter((m) => m.id !== 'receipts'), connectors);

    expect(r.refused).toEqual([]);
    expect(findService(r.modules, SERVICES.issuedReceipts)).toBeUndefined();
    expect(r.modules.map((m) => m.id)).toContain('billing');
  });
});
