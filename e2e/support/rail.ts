import { expect, type Screen } from 'e2e';

// The foot of the rail (docs/adr/0075): the name of whoever uses Keystone, their role and whether others' saves arrive
// on the line under it, and, behind it, the menu with Profile, the keys, where the records are kept and Sign out.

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
