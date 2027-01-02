import type { Locator, Screen } from 'e2e';

// Writing an excuse letter (packages/modules/excuses), as a person does, for the suites that walk it.

/** Long enough to send, and made up. */
export const THESIS = 'as I am required to attend my thesis defense at the university';
export const OUR_THESIS = 'as we are required to attend our thesis defense at the university';

/** Signs in the box in `on` (the form, or the sheet handed to someone), with one stroke. */
export async function sign(on: Locator) {
  await on.getByRole('img', 'Sign here').dragTo(on.getByRole('button', 'Clear'));
}

/** Picks `choice` from the list `label` on `form`. */
export async function pick(screen: Screen, form: Locator, label: string, choice: string) {
  await form.getByRole('combobox', label).tap();
  await screen.getByRole('option', choice).tap();
}

/** Sets who letters go to and who notes interns' letters, under Letter settings. */
export async function setOffice(screen: Screen, name: string) {
  await screen.getByRole('button', 'Letter settings…').tap();
  const sheet = screen.getByRole('dialog', 'Letter settings');

  await sheet.getByRole('textbox', 'Addressed to', { exact: true }).fill(name);
  await sheet.getByRole('textbox', 'Title', { exact: true }).fill('HR Officer');
  await sheet.getByRole('textbox', 'Greeting', { exact: true }).fill(`Dear ${name}:`);
  await sheet.getByRole('button', 'Add a name').first().tap();
  await sheet.getByRole('textbox', 'Name 1').fill(name);
  await sheet.getByRole('textbox', 'Title 1').fill('HR Officer');
  await sheet.getByRole('button', 'Save settings').tap();
}

/** Sets who employees' letters go to, under Letter settings once interns' are set. */
export async function setEmployeesOffice(screen: Screen, to: readonly (readonly [name: string, title: string])[], greeting: string) {
  await screen.getByRole('button', 'Letter settings…').tap();
  const sheet = screen.getByRole('dialog', 'Letter settings');

  for (const [i, [name, title]] of to.entries()) {
    if (i) await sheet.getByRole('button', 'Add an addressee').tap();
    await sheet.getByRole('textbox', `Addressee ${i + 1}`, { exact: true }).fill(name);
    await sheet.getByRole('textbox', `Title of addressee ${i + 1}`).fill(title);
  }

  await sheet.getByRole('textbox', 'Employees’ greeting').fill(greeting);
  await sheet.getByRole('button', 'Save settings').tap();
}

/** Names the departments and who else signs each one's letters, under Letter settings once interns' are set. */
export async function setDepartments(screen: Screen, departments: readonly (readonly [department: string, name: string, title: string])[]) {
  await screen.getByRole('button', 'Letter settings…').tap();
  const sheet = screen.getByRole('dialog', 'Letter settings');

  for (const [i, [department, name, title]] of departments.entries()) {
    await sheet.getByRole('button', 'Add a department').tap();
    await sheet.getByRole('textbox', `Department ${i + 1}`).fill(department);
    await sheet.getByRole('textbox', `Signatory ${i + 1}`, { exact: true }).fill(name);
    await sheet.getByRole('textbox', `Signatory ${i + 1}’s title`).fill(title);
  }

  await sheet.getByRole('button', 'Save settings').tap();
}
