import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';

// Budget Proposals (packages/modules/proposals, docs/adr/0059). This suite runs the build that keeps its records on the
// computer, where nobody signs in, so the screen opens for whoever is there; in the cloud it opens only for a member
// the CEO gives it to, which the kit's tests prove (registryFor) and firestore.rules hold. The sample data has no
// proposals and no requests for funds.

/** Writes a proposal with two budget lines on the form's tab and saves it. */
async function write(screen: Screen) {
  await screen.getByRole('button', 'New proposal').tap();
  const form = screen.getByRole('form', 'New proposal');

  await form.getByRole('textbox', 'Title').fill('Team building');
  await form.getByRole('textbox', 'Purpose').fill('A day out for the staff, before the busy season.');
  await form.getByRole('combobox', 'Line 1 description').fill('Venue');
  await form.getByRole('textbox', 'Line 1 amount').fill('15000');
  await form.getByRole('button', 'Add line').tap();
  await form.getByRole('combobox', 'Line 2 description').fill('Food');
  await form.getByRole('textbox', 'Line 2 amount').fill('7500.50');
  await form.getByRole('textbox', 'Prepared by').fill('Jean Ramos');
  await form.getByRole('button', 'Save proposal').tap();
}

test('writes a proposal, refused until it says what the CEO needs, and prints it as a paper', async ({ app, screen }) => {
  await app.open('/#proposals');

  await expect(screen.getByRole('heading', { name: 'Budget Proposals', level: 1 })).toBeVisible();
  await expect(screen.getByText('No proposals yet. Write one, print it for the CEO, and ask for its budget here.')).toBeVisible();

  await screen.getByRole('button', 'New proposal').tap();
  const form = screen.getByRole('form', 'New proposal');

  await form.getByRole('button', 'Save proposal').tap();
  await expect(form.getByRole('alert')).toHaveText('Give the proposal a title.');

  await write(screen);
  await expect(screen.getByRole('dialog', 'BP-2026-0001 saved. Ask for its budget when it is ready.')).toBeVisible();

  // The form keeps it, beside its paper, ready to print.
  const saved = screen.getByRole('form', 'Editing BP-2026-0001');
  const paper = screen.getByRole('article', 'Budget proposal BP-2026-0001');

  await expect(saved.getByRole('button', 'Print')).toBeVisible();
  await expect(paper).toContainText('Twenty-Two Thousand Five Hundred Pesos and 50/100 Only');
  await expect(paper).toContainText('A day out for the staff, before the busy season.');

  await screen.getByRole('tab', /^Proposals/).tap();
  await expect(screen.getByRole('table', 'Budget proposals').getByRole('row', /^BP-2026-0001 Nov 2, 2026 Team building A day out for the staff, before the busy season\. ₱22,500\.50 .*Proposed/)).toBeVisible();
  await expect(screen.getByText('1 proposal for ₱22,500.50; 0 asked for.')).toBeVisible();

  // In the Activity Log by its number only: every member reads the log.
  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Budget proposals').tap();
  await expect(screen.getByText('BP-2026-0001 written by Jean Ramos.')).toBeVisible();
});

test('asks for its budget in Requests for Funds, and follows the request there', async ({ app, screen }) => {
  // A first request is paid by transfer, and nobody signs in here to keep a bank account on My Profile: one request by
  // transfer gives the account the next one goes to.
  await app.open('/#funds');
  await screen.getByRole('tab', /^Request entry/).tap();
  const request = screen.getByRole('form', 'New request');

  await request.getByRole('textbox', 'What it is for').fill('Revolving fund');
  await request.getByRole('combobox', 'Line 1 description').fill('Pantry groceries');
  await request.getByRole('textbox', 'Line 1 amount').fill('3250');
  await request.getByRole('textbox', 'Bank').fill('BDO');
  await request.getByRole('textbox', 'Account name').fill('Jean Ramos');
  await request.getByRole('textbox', 'Account number').fill('0012 3456 7890');
  await request.getByRole('textbox', 'Requested by').fill('Jean Ramos');
  await request.getByRole('button', 'Send for approval').tap();
  await expect(screen.getByRole('dialog', 'RF-2026-0001 sent to the CEO for approval.')).toBeVisible();

  await app.open('/#proposals');
  await write(screen);
  await screen.getByRole('form', 'Editing BP-2026-0001').getByRole('button', 'Ask for funds…').tap();
  const asking = screen.getByRole('alertdialog', 'Ask for BP-2026-0001\'s budget?');

  await expect(asking).toContainText('every member sees the request there');
  await asking.getByRole('button', 'Ask for funds').tap();
  await expect(screen.getByRole('dialog', 'RF-2026-0002 sent to the CEO for approval, for BP-2026-0001.')).toBeVisible();

  // Locked while the request waits, and saying where it stands.
  const viewing = screen.getByRole('form', 'Viewing BP-2026-0001');

  await expect(viewing.getByText('BP-2026-0001 asked for its budget in RF-2026-0002, so it can no longer be changed.')).toBeVisible();
  await expect(viewing.getByText('RF-2026-0002 in Requests for Funds.')).toBeVisible();
  await expect(viewing.getByRole('button', 'Ask for funds…')).toBeHidden();

  // The request is an ordinary one, waiting for the CEO, paid to the same account as the last.
  await viewing.getByRole('button', 'Open Requests for Funds').tap();
  await screen.getByRole('tab', /^Requests/).tap();
  await expect(screen.getByRole('table', 'Requests for funds').getByRole('row', /^RF-2026-0002 Nov 2, 2026 Team building \(budget proposal BP-2026-0001\) Jean Ramos · Bank transfer ₱22,500\.50 ASAP Pending Pending/)).toBeVisible();

  // Withdrawn there, the proposal can be changed and asked for again.
  await screen.getByRole('button', 'Actions for RF-2026-0002').tap();
  await screen.getByRole('menuitem', 'Withdraw…').tap();
  const withdrawing = screen.getByRole('alertdialog', 'Withdraw RF-2026-0002?');

  await withdrawing.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await withdrawing.getByRole('button', 'Withdraw').tap();

  await app.open('/#proposals');
  await expect(screen.getByRole('form', 'Editing BP-2026-0001').getByRole('button', 'Ask for funds…')).toBeVisible();
  await screen.getByRole('tab', /^Proposals/).tap();
  await expect(screen.getByRole('table', 'Budget proposals').getByRole('row', /^BP-2026-0001 .*Withdrawn RF-2026-0002/)).toBeVisible();
});

test('asks first, then deletes a proposal', async ({ app, screen }) => {
  await app.open('/#proposals');
  await write(screen);
  await screen.getByRole('tab', /^Proposals/).tap();

  await screen.getByRole('button', 'Actions for BP-2026-0001, Team building').tap();
  await screen.getByRole('menuitem', 'Delete…').tap();
  const deleting = screen.getByRole('alertdialog', 'Delete BP-2026-0001?');

  await expect(deleting).toContainText('“Team building” is deleted, with its budget.');
  await deleting.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await deleting.getByRole('button', 'Delete').tap();

  await expect(screen.getByRole('dialog', 'BP-2026-0001 deleted.')).toBeVisible();
  await expect(screen.getByText('No proposals yet. Write one, print it for the CEO, and ask for its budget here.')).toBeVisible();
});

test('names what a proposal is missing, field by field, and prints its plan and the day the money is needed', async ({ app, screen }) => {
  await app.open('/#proposals');
  await screen.getByRole('button', 'New proposal').tap();
  const form = screen.getByRole('form', 'New proposal');
  const save = form.getByRole('button', 'Save proposal');
  const refusal = form.getByRole('alert');

  await form.getByRole('textbox', 'Title').fill('Onboarding kits');
  await save.tap();
  await expect(refusal).toHaveText('Say what it is for and why it is needed.');
  await form.getByRole('textbox', 'Purpose').fill('A shirt and a notebook for each new hire.');
  await save.tap();
  await expect(refusal).toHaveText('List the budget, each line with its amount.');
  await form.getByRole('textbox', 'Line 1 amount').fill('4000');
  await save.tap();
  await expect(refusal).toHaveText('Say what budget line 1 is for.');
  await form.getByRole('combobox', 'Line 1 description').fill('Shirts');
  await form.getByRole('textbox', 'Line 1 amount').fill('');
  await save.tap();
  await expect(refusal).toHaveText('Enter the amount for budget line 1, Shirts.');
  await form.getByRole('textbox', 'Line 1 amount').fill('4000');
  await form.getByRole('combobox', 'Needed by').tap();
  await screen.getByRole('option', 'By a date').tap();
  await save.tap();
  await expect(refusal).toHaveText('Choose the date the money is needed by, or as soon as possible.');
  await form.getByRole('textbox', 'Date needed').fill('2026-11-20');
  await save.tap();
  await expect(refusal).toHaveText('Enter your name, so the CEO knows who prepared it.');
  await form.getByRole('textbox', 'Prepared by').fill('Jean Ramos');
  await form.getByRole('textbox', 'Plan').fill('Ordered this week, handed out on the first day.');
  await save.tap();
  await expect(screen.getByRole('dialog', 'BP-2026-0001 saved. Ask for its budget when it is ready.')).toBeVisible();

  const paper = screen.getByRole('article', 'Budget proposal BP-2026-0001');

  await expect(paper).toContainText('Ordered this week, handed out on the first day.');
  await expect(paper).toContainText('Four Thousand Pesos Only');
  await screen.getByRole('tab', /^Proposals/).tap();
  await expect(screen.getByRole('table', 'Budget proposals').getByRole('row', /^BP-2026-0001 .* ₱4,000\.00 Nov 20, 2026 Proposed/)).toBeVisible();
});

test('keeps a draft of a proposal, and changes a saved one', async ({ app, screen, browser }) => {
  await app.open('/#proposals');
  await screen.getByRole('button', 'New proposal').tap();
  const form = screen.getByRole('form', 'New proposal');

  await form.getByRole('textbox', 'Title').fill('Year-end party');
  await form.getByRole('button', 'Save draft').tap();
  await expect(screen.getByRole('dialog', 'Draft saved. Open it again from Drafts.')).toBeVisible();
  await screen.getByRole('button', 'New proposal').tap();
  await expect(form.getByRole('textbox', 'Title')).toHaveValue('');
  await screen.getByRole('tab', /^Proposals/).tap();
  await screen.getByRole('list', 'Drafts').getByRole('listitem', 'Year-end party · ₱0.00').getByRole('button', 'Open').tap();
  await expect(form.getByRole('textbox', 'Title')).toHaveValue('Year-end party');
  await form.getByRole('textbox', 'Purpose').fill('To thank the staff for the year.');
  await form.getByRole('combobox', 'Line 1 description').fill('Food');
  await form.getByRole('textbox', 'Line 1 amount').fill('30000');
  await form.getByRole('textbox', 'Prepared by').fill('Jean Ramos');
  await form.getByRole('button', 'Save proposal').tap();

  // Saved, it leaves the drafts, and can still be changed, until its budget is asked for.
  const saved = screen.getByRole('form', 'Editing BP-2026-0001');

  await saved.getByRole('textbox', 'Line 1 amount').fill('25000');
  await saved.getByRole('button', 'Save changes').tap();
  await expect(screen.getByRole('article', 'Budget proposal BP-2026-0001')).toContainText('Twenty-Five Thousand Pesos Only');
  const file = await browser.waitForDownload(async () => { await saved.getByRole('button', 'Export PDF').tap(); });

  expect(file.suggestedFilename).toBe('BP-2026-0001 budget proposal.pdf');
  await screen.getByRole('tab', /^Proposals/).tap();
  await expect(screen.getByRole('list', 'Drafts')).toBeHidden();
  await expect(screen.getByRole('table', 'Budget proposals').getByRole('row', /^BP-2026-0001 .* Year-end party .* ₱25,000\.00/)).toBeVisible();
});
