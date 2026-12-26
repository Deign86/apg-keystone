import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { savedDrafts } from '@keystone/core';
import { App, AUTOSAVE_MS, buildRegistry, KeystoneStore } from '@keystone/kit';
import { memoryPlatform } from '@keystone/kit/testing';
import { UNDERSTOOD } from '@keystone/ui';
import { soaModule } from '../src';
import { statementsOf } from '../src/rules';

// The Statements of Account screen in the app, on a computer that has saved nothing: the form works the lease out as it
// is typed, saving refuses what is missing with the rule's sentence, and a saved statement opens again and can be
// removed. Only the clock is fixed, at 24 Nov 2026, so the number and dates hold.

async function open() {
  const store = await KeystoneStore.open(memoryPlatform().platform);

  window.location.hash = '#soa';
  render(<App store={store} registry={buildRegistry([soaModule], [])} />);
  await act(async () => {});
  show(/^Statement entry/);

  return store;
}

/** Shows one of the screen's two tabs: the statements saved, or the form. */
const show = (tab: RegExp) => fireEvent.click(screen.getByRole('tab', { name: tab }));

const form = (name = 'New statement of account') => within(screen.getByRole('form', { name }));

function type(label: string, value: string) {
  fireEvent.change(form().getByLabelText(label), { target: { value } });
}

/** The company's form: 354.4 sqm at ₱600 from Jan 1, 2027, the default two months' deposit and advance. */
function fillLease() {
  type('Client', 'Northwind Retail Corp.');
  type('Property address', 'Unit 5, Ortigas Avenue, Pasig');
  type('Floor area (sqm)', '354.4');
  type('Rate per sqm', '600');
  type('Contract commencement', '2027-01-01');
}

async function save() {
  fireEvent.click(form().getByRole('button', { name: 'Save statement' }));
  await act(async () => {});
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 24, 9, 5));
});

afterEach(() => {
  vi.useRealTimers();
  window.location.hash = '';
});

describe('the Statements of Account screen', () => {
  it('changes a check’s number where it is on the paper, and the checks after it follow', async () => {
    await open();
    fillLease();
    type('First check number', '029458');
    const preview = within(screen.getByRole('article', { name: 'Statement of account SOA-2026-001' }));

    // Named by its number, and described by what a press does.
    const check = (no: string) => preview.getByRole('button', { name: no });

    expect(check('029460')).toHaveAttribute('aria-description', 'Change check 3’s number');
    fireEvent.click(check('029460'));
    const field = preview.getByRole('textbox', { name: 'Check 3 number' });

    fireEvent.change(field, { target: { value: '030001' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.blur(field);
    await act(async () => {});

    expect(check('030001')).toHaveAttribute('aria-description', 'Change check 3’s number');
    expect(check('030002')).toHaveAttribute('aria-description', 'Change check 4’s number');
    expect(check('029459')).toHaveAttribute('aria-description', 'Change check 2’s number');
  });

  it('prints the payee under the title typed, and a detail added at the top', async () => {
    await open();
    fillLease();
    type('Payee', 'DC88 Corporation');
    type('Payee\u2019s title', 'Lessor');
    fireEvent.click(form().getByRole('button', { name: 'Add a detail at the top' }));
    type('Detail 1 label', 'Floor');
    type('Detail 1 value', '3rd floor, Room 7');
    const preview = within(screen.getByRole('article', { name: 'Statement of account SOA-2026-001' }));

    expect(preview.getByText('Lessor').nextElementSibling).toHaveTextContent('DC88 Corporation');
    expect(preview.getByText('Floor').nextElementSibling).toHaveTextContent('3rd floor, Room 7');
  });

  it('starts with none saved and the next number', async () => {
    await open();

    expect(screen.getByRole('heading', { name: 'Statements of Account', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/^No statements of account yet\. Each works out the rent/)).toBeInTheDocument();
    expect(form().getByRole('textbox', { name: 'SOA No.' })).toHaveValue('SOA-2026-001');
    expect(form().getByLabelText('Prepared as of')).toHaveValue('2026-11-24');
  });

  it('works the lease out as it is typed', async () => {
    await open();
    fillLease();

    expect(form().getByText('Base rent ₱212,640.00 · VAT ₱25,516.80 · EWT (₱10,632.00)')).toBeInTheDocument();
    expect(form().getByText('₱227,524.80 a month')).toBeInTheDocument();
    // Two months' deposit (₱425,280) and two months' advance (₱455,049.60), no reservation yet.
    expect(form().getByText('Due on signing ₱880,329.60')).toBeInTheDocument();

    type('Reservation paid', '212,640');
    expect(form().getByText('Due on signing ₱667,689.60')).toBeInTheDocument();

    fireEvent.click(form().getByRole('checkbox', { name: 'Add 12% VAT' }));
    // VAT off: ₱212,640 less ₱10,632 EWT.
    expect(form().getByText('₱202,008.00 a month')).toBeInTheDocument();
  });

  it('says where the checks start and how many there are until they are set', async () => {
    await open();
    fillLease();

    expect(screen.getByText('Empty: March 2027, the month after the advance.')).toBeInTheDocument();
    expect(screen.getByText('Empty: 10, the months the advance does not pay.')).toBeInTheDocument();
  });

  it('refuses a statement with something missing, with the sentence to show, and saves nothing', async () => {
    const store = await open();

    fillLease();
    type('Client', '');
    await save();

    expect(form().getByRole('alert')).toHaveTextContent('Enter the client.');
    expect(statementsOf(store.state)).toEqual([]);
  });

  it('saves a statement to the register and the log, then opens it again and removes it', async () => {
    const store = await open();

    fillLease();
    await save();

    expect(statementsOf(store.state).map((a) => [a.no, a.client, a.sqm, a.rate])).toEqual([['SOA-2026-001', 'Northwind Retail Corp.', 354.4, 600]]);
    expect(store.state.log[0]).toMatchObject({ mod: 'SOA', text: 'SOA-2026-001 for Northwind Retail Corp., Unit 5, Ortigas Avenue, Pasig (₱227,524.80 a month, ₱880,329.60 on signing) prepared as of November 24, 2026.' });
    expect(form().getByRole('textbox', { name: 'SOA No.' })).toHaveValue('SOA-2026-002');
    // The blank form offers the statement just saved back, to print.
    expect(form().getByRole('button', { name: 'Open it to print' })).toBeInTheDocument();
    show(/^Statements saved/);
    const register = within(screen.getByRole('table', { name: 'Statements saved' }));

    expect(register.getByRole('cell', { name: 'SOA-2026-001' }).closest('tr')).toHaveTextContent(/₱227,524\.80.*₱880,329\.60/);

    fireEvent.click(register.getByRole('cell', { name: 'SOA-2026-001' }));
    await act(async () => {});
    expect(form('Editing SOA-2026-001').getByRole('textbox', { name: 'Floor area (sqm)' })).toHaveValue('354.4');

    show(/^Statements saved/);
    fireEvent.click(screen.getByRole('button', { name: /^Actions for .*SOA-2026-001/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove…' }));
    const dialog = within(await screen.findByRole('alertdialog', { name: 'Remove SOA-2026-001?' }));

    fireEvent.click(dialog.getByRole('checkbox', { name: UNDERSTOOD }));
    fireEvent.click(dialog.getByRole('button', { name: 'Remove statement' }));
    await act(async () => {});
    expect(statementsOf(store.state)).toEqual([]);
    expect(store.state.log[0]).toMatchObject({ mod: 'SOA', text: 'SOA-2026-001 for Northwind Retail Corp. removed.' });
    // It was open in the form, which is blank again: nothing is left to save over.
    show(/^Statement entry/);
    expect(form().getByRole('textbox', { name: 'SOA No.' })).toHaveValue('SOA-2026-001');
  });
});

// Drafts that save themselves (docs/adr/0041): typing is kept as a draft once it rests, without a word; the form left
// for another, the screen left, or Keystone hidden or closed keeps it at once; a form emptied, or saved for real,
// takes its draft away. Real timers wait out the pause; only the date is fixed.
describe('drafts that save themselves', () => {
  /** Time for the pauses a test waits out in real time, under a full run's load. */
  const PAUSES = 20_000;

  /** Typing rests long enough for the draft to save itself. */
  const rest = () => act(() => new Promise<void>((r) => { setTimeout(r, AUTOSAVE_MS + 150); }));
  const draftsOf = (store: KeystoneStore) => savedDrafts(store.state, 'soa', store.ctx).map((d) => d.title);

  it('keeps what is typed within a second, saying nothing, and saves over it as typing goes on', async () => {
    const store = await open();

    type('Client', 'Northwind Retail Corp.');
    expect(draftsOf(store)).toEqual([]);
    await rest();
    expect(draftsOf(store)).toEqual(['Northwind Retail Corp.']);
    expect(store.state.log).toEqual([]);
    expect(screen.queryByText('Draft saved. Open it again from Drafts.')).toBeNull();
    expect(form().getByText('Draft saved 09:05')).toBeInTheDocument();
    show(/^Statements saved/);
    expect(within(screen.getByRole('list', { name: 'Drafts' })).getByRole('listitem', { name: 'Northwind Retail Corp.' })).toBeInTheDocument();
    show(/^Statement entry/);

    type('Property address', 'Unit 5, Ortigas Avenue, Pasig');
    await rest();
    expect(draftsOf(store)).toEqual(['Northwind Retail Corp. · Unit 5, Ortigas Avenue, Pasig']);
  }, PAUSES);

  it('keeps the form left for a new one at once, and saves nothing of the blank form', async () => {
    const store = await open();

    type('Client', 'Northwind Retail Corp.');
    fireEvent.click(screen.getByRole('button', { name: 'New statement' }));
    await act(async () => {});
    expect(draftsOf(store)).toEqual(['Northwind Retail Corp.']);
    expect(form().getByRole('combobox', { name: 'Client' })).toHaveValue('');
    await rest();
    expect(draftsOf(store)).toEqual(['Northwind Retail Corp.']);
  }, PAUSES);

  it('keeps what was typed when the screen is left, or Keystone is hidden, before typing rests', async () => {
    const first = await open();

    type('Client', 'Northwind Retail Corp.');
    cleanup();
    expect(draftsOf(first)).toEqual(['Northwind Retail Corp.']);

    const platform = memoryPlatform();
    const store = await KeystoneStore.open(platform.platform);

    window.location.hash = '#soa';
    render(<App store={store} registry={buildRegistry([soaModule], [])} />);
    await act(async () => {});
    show(/^Statement entry/);
    type('Client', 'Harbor Point Logistics Corp.');
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    await act(async () => {});
    // Kept and written at once: the window may be gone before a later save.
    expect(draftsOf(store)).toEqual(['Harbor Point Logistics Corp.']);
    expect(platform.files.state).toContain('Harbor Point Logistics Corp.');
  }, PAUSES);

  it('takes the draft away when the form is emptied, and when the statement is saved for real', async () => {
    const store = await open();

    type('Client', 'Northwind Retail Corp.');
    await rest();
    type('Client', '');
    await rest();
    expect(draftsOf(store)).toEqual([]);
    show(/^Statements saved/);
    expect(screen.queryByRole('list', { name: 'Drafts' })).toBeNull();
    show(/^Statement entry/);

    fillLease();
    await rest();
    expect(draftsOf(store)).toEqual(['Northwind Retail Corp. · Unit 5, Ortigas Avenue, Pasig']);
    await save();
    await rest();
    expect(statementsOf(store.state).map((a) => a.no)).toEqual(['SOA-2026-001']);
    expect(draftsOf(store)).toEqual([]);
  }, PAUSES);
});
