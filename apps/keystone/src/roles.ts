import type { MemberRole } from '@keystone/core';

/**
 * What every role opens: Home, with the shortcuts to the connected systems; the Directory everyone picks people from;
 * and Settings (docs/adr/0081), with one's own four pages, My Profile, This Device, Appearance and Preferences, and User
 * Accounts, where everyone reads who can open the records. And the interns' Daily Progress. A role that opens more of Settings names those pages on its own line.
 */
const EVERYONE = ['home', 'directory', 'excuses', 'progress', 'settings', 'profile', 'device', 'appearance', 'preferences', 'accounts'];

/**
 * The roles the CEO may give a member besides staff, each with the screens it opens (docs/adr/0072). The CEO and staff
 * open every screen and are not listed. To add a role, add a line; to open a screen for one, add the screen's id to
 * its line. A screen that is not installed is skipped, so removing a part needs no change here; nor does a hidden one
 * (docs/adr/0082), which opens for no role.
 *
 * `gives` is what a role's members may do without the CEO giving it to each: HR's interns answer excuse letters, as part of
 * HR's work (docs/adr/0084). firestore.rules name the same roles (`excuseApprover`), so change both together.
 *
 * Onboard opens for the CEO, staff, and HR's and IT's interns, since it holds interns' medical papers, and Certify with
 * it, since it works from the same records (docs/adr/0088).
 * firestore.rules and storage.rules hold it (`opensOnboard`), so change them with these lines.
 *
 * The ids are saved on the member in the cloud, and the other APG systems that share Keystone's sign-in read them
 * there: renaming one is a change in those systems too.
 */
export const roles: MemberRole[] = [
  { id: 'accounting-intern', label: 'Accounting Intern', opens: [...EVERYONE, 'vouchers', 'funds', 'billing', 'soa', 'receipts', 'banks', 'payroll'] },
  { id: 'hr-intern', label: 'HR Intern', opens: [...EVERYONE, 'interns', 'daily-progress', 'onboard', 'certify', 'timekeeping'], gives: ['excuseApprover'] },
  { id: 'marketing-intern', label: 'Marketing Intern', opens: EVERYONE },
  { id: 'it-intern', label: 'IT Intern', opens: 'all' },
];
