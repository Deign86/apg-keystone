import { expect, type Screen } from 'e2e';

// The foot of the rail (docs/adr/0075): the name of whoever uses Keystone, their role and whether others' saves arrive
// on the line under it, and, behind it, the menu with My Profile, the keys, where the records are kept and Sign out.

/** That the rail names this person, with this role under their name. */
export async function expectSignedInAs(screen: Screen, name: string, role: string, options: { timeout?: number } = {}) {
  const rail = screen.getByRole('navigation', 'Keystone');

  await expect(rail.getByRole('button', name)).toBeVisible(options);
  await expect(rail.getByText(new RegExp(`^${role} · `))).toBeVisible(options);
}

/** Opens the menu under the name at the foot of the rail, unless it is open: `Administrator` where nobody signs in. */
export async function openAccountMenu(screen: Screen, name = 'Administrator') {
  const account = screen.getByRole('navigation', 'Keystone').getByRole('button', name);

  if ((await account.getAttribute('aria-expanded')) !== 'true') await account.tap();
}

/** The pages of Settings by their names (docs/adr/0081), in its list's order, for whoever opens every one. */
export const SETTINGS = ['My Profile', 'This Device', 'Appearance', 'Preferences', 'Company Details', 'Bank Accounts', 'User Accounts', 'Roles', 'Claude API Key', 'Backup and Data'];

/** The list of pages in Settings, beside the page that is open or, on a phone, alone. */
export const settingsList = (screen: Screen) => screen.getByRole('navigation', 'Settings').getByRole('listitem').getByRole('button');

/** Opens a page of Settings as a person does: Settings at the foot of the rail, then the page from its list. */
export async function openSettings(screen: Screen, title: string) {
  await screen.getByRole('navigation', 'Keystone').getByRole('button', /^Settings/).tap();
  await screen.getByRole('navigation', 'Settings').getByRole('button', title).tap();
}
