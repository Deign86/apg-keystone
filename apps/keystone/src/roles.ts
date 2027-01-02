import type { MemberRole } from '@keystone/core';

/**
 * What every role opens: Home; Excuse Letters, where anyone files their own (docs/adr/0084); Property Leads, whose numbers are called
 * to make listings (docs/adr/0096); Daily Progress; and Settings
 * (docs/adr/0081) with one's own four pages, My Profile, This Device, Appearance and Preferences.
 */
const EVERYONE = ['home', 'excuses', 'tarps', 'progress', 'settings', 'profile', 'device', 'appearance', 'preferences'];

/** What every employee opens besides: the Directory, Requests for Funds, and User Accounts, where they read who can open the records. */
const EMPLOYEES = [...EVERYONE, 'directory', 'funds', 'accounts'];

/**
 * What every intern opens, by what their daily progress reports say they do (docs/adr/0092), and the connected systems on
 * their Home: listings and posts, their designs, the front desk's time-ins, ID cards, and the interns' own apps
 * as a desktop app. Not the website's admin portal, which holds inquiries, payments and applicants.
 */
const INTERN_SYSTEMS = ['list-it', 'apg-map', 'post-it', 'branding-studio', 'attendance', 'id-maker-app', 'intern-systems'];

/** The money records' lists in the cloud: vouchers, billing statements, and the drafts saved on those forms. */
const MONEY = [{ list: 'cv' }, { list: 'bs' }, { list: 'drafts' }];

/** Employees' days, which a member given Payroll reads whatever their role: pay is worked out from them. */
const TIME = { list: 'dtr', unless: 'payroll' };

/** What no intern is sent: those, requests for funds, and the Directory, with its vendors', clients' and employees' TINs. */
const EMPLOYEES_ONLY = [...MONEY, TIME, { list: 'rf' }, { list: 'dir' }];

/** The interns' records HR works on: Onboard and Certify, and the two screens they replaced (docs/adr/0082). */
const INTERNS_PAPERS = ['onboard', 'certify', 'interns', 'daily-progress'];

/**
 * Where each role starts, until the CEO or IT ticks something else for it on the Roles screen (docs/adr/0095): the roles the
 * CEO may give a member besides staff, each with the screens it opens (docs/adr/0072) and the connected
 * systems on its Home (docs/adr/0092). With the CEO they are the kinds of account the owner named: CEO, IT, HR, Marketing
 * and Intern; an intern in HR also opens the interns' papers. The CEO and staff open every screen and are not listed; staff
 * is for a member nobody has given one of these yet. To add a role, add a line; to open a screen or a system for one, add
 * its id to its line. One that is not installed is skipped, so removing a part needs no change here; nor does a hidden one
 * (docs/adr/0082), which opens for no role.
 *
 * `gives` is what a role's members may do without the CEO giving it to each: HR and its interns answer excuse letters
 * (docs/adr/0084), HR sets employees' pay (docs/adr/0090), and IT opens everything, to help with it. firestore.rules say
 * the same of a role nobody has ticked (`atFirst`), so change both together.
 *
 * `withholds` are the cloud's lists a role is never sent, being the records of screens it does not open.
 *
 * `works` is whether its members are employees or interns (docs/adr/0103), until the CEO or IT says otherwise of one on User
 * Accounts. IT is mostly interns, so its administrator is set to employee there.
 *
 * Onboard opens for the CEO, staff, IT, HR and its interns, since it holds interns' medical papers, and Certify with it,
 * since it works from the same records (docs/adr/0088). firestore.rules (`atFirst`) and storage.rules (`opensOnboard`)
 * hold it, so change them with these lines.
 *
 * The ids are saved on the member in the cloud, and the other APG systems that share Keystone's sign-in read them there:
 * renaming one, or adding one, is a change in those systems too. So IT keeps the id `it-intern`, whoever in IT holds it, and
 * accounting's and marketing's interns, plain interns now, keep theirs until the CEO next changes their role (`formerly`).
 */
export const roles: MemberRole[] = [
  { id: 'it-intern', label: 'IT', works: 'intern', opens: 'all', gives: ['excuseApprover', 'payroll'] },
  { id: 'hr', label: 'HR', works: 'employee', opens: [...EMPLOYEES, 'timekeeping', ...INTERNS_PAPERS], gives: ['excuseApprover', 'payroll'], withholds: MONEY },
  { id: 'marketing', label: 'Marketing', works: 'employee', opens: EMPLOYEES, withholds: [...MONEY, TIME] },
  { id: 'intern', label: 'Intern', works: 'intern', formerly: ['accounting-intern', 'marketing-intern'], opens: EVERYONE, systems: INTERN_SYSTEMS, withholds: EMPLOYEES_ONLY },
  { id: 'hr-intern', label: 'HR Intern', works: 'intern', opens: [...EVERYONE, ...INTERNS_PAPERS], systems: INTERN_SYSTEMS, gives: ['excuseApprover'], withholds: EMPLOYEES_ONLY },
];
