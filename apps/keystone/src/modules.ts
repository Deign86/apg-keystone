import { comingSoon, type ModuleDef } from '@keystone/kit';
import { accountsModule } from '@keystone/module-accounts';
import { activityModule } from '@keystone/module-activity';
import { appearanceModule } from '@keystone/module-appearance';
import { banksModule } from '@keystone/module-banks';
import { billingModule } from '@keystone/module-billing';
import { claudeKeyModule } from '@keystone/module-claude-key';
import { companyModule } from '@keystone/module-company';
import { dailyProgressModule } from '@keystone/module-daily-progress';
import { dataModule } from '@keystone/module-data';
import { deviceModule } from '@keystone/module-device';
import { directoryModule } from '@keystone/module-directory';
import { excusesModule } from '@keystone/module-excuses';
import { fundsModule } from '@keystone/module-funds';
import { homeModule } from '@keystone/module-home';
import { internAppsModules } from '@keystone/module-intern-apps';
import { internsModule } from '@keystone/module-interns';
import { overviewModule } from '@keystone/module-overview';
import { payrollModule } from '@keystone/module-payroll';
import { preferencesModule } from '@keystone/module-preferences';
import { profileModule } from '@keystone/module-profile';
import { proposalsModule } from '@keystone/module-proposals';
import { receiptsModule } from '@keystone/module-receipts';
import { rolesModule } from '@keystone/module-roles';
import { settingsModule } from '@keystone/module-settings';
import { soaModule } from '@keystone/module-soa';
import { tarpsModule } from '@keystone/module-tarps';
import { timekeepingModule } from '@keystone/module-timekeeping';
import { vouchersModule } from '@keystone/module-vouchers';

/**
 * The installed screens. Each is its own package (packages/modules/<id>); to remove one,
 * delete its line here and its entry in this app's package.json. Its rail entry, Home
 * tile, Overview figure, finding, waiting items, log filter and services go with it.
 */
export const builtInModules: ModuleDef[] = [
  homeModule, overviewModule, vouchersModule, fundsModule, proposalsModule, billingModule, soaModule, receiptsModule, directoryModule, activityModule, timekeepingModule, excusesModule,
  payrollModule, tarpsModule, internsModule, dailyProgressModule, settingsModule, profileModule, deviceModule, appearanceModule, preferencesModule, companyModule, banksModule, accountsModule, rolesModule, claudeKeyModule, dataModule, ...internAppsModules,
];

/**
 * The screens open in every build: Home, which holds the shortcuts to the connected systems, Check Vouchers, Requests
 * for Funds, where staff list expenses for the CEO to approve (docs/adr/0011, 0021), Billing Statements, with the
 * Directory its clients are picked from (a statement can bill no one without it), Statements of Account for leases
 * (docs/adr/0040), Settings (docs/adr/0081) with My Profile, where whoever is signed in changes their name (docs/adr/0020)
 * and password, This Device, Appearance and Preferences (docs/adr/0085), User Accounts, where the
 * CEO makes the staff's sign-ins, Roles, where the CEO and IT tick what each kind of account opens (docs/adr/0095), Claude API Key, where they put in what drafts are written with (docs/adr/0101), and Bank Accounts and Company Details, which vouchers print from now that nothing is
 * built in (docs/adr/0018), Interns (docs/adr/0056), the Daily Progress Report of the interns' work (docs/adr/0066), Budget Proposals, which opens only for a member the CEO gives
 * it to (docs/adr/0059), Excuse Letters (docs/adr/0084), and Timekeeping and Payroll for employees, Payroll only for the CEO and a member the CEO gives it to (docs/adr/0090), and Property Leads (docs/adr/0096). The others show behind "Coming soon" except in a beta build (docs/adr/0017, 0019). To release
 * one, add its id here.
 */
export const RELEASED = ['home', 'vouchers', 'funds', 'billing', 'soa', 'receipts', 'directory', 'settings', 'profile', 'device', 'appearance', 'preferences', 'accounts', 'roles', 'claude-key', 'banks', 'company', 'interns', 'daily-progress', 'proposals', 'excuses', 'timekeeping', 'payroll', 'tarps', 'onboard', 'progress', 'certify'];

/**
 * The installed screens nobody opens, in any build (docs/adr/0082): APG Intern Systems, on Home, does the work of
 * Interns and of the Daily Progress Report. What they kept is still read, saved and backed up. To open one again,
 * delete its id here.
 */
export const HIDDEN = ['interns', 'daily-progress'];

/** The interns' apps (docs/adr/0088): only where their pages are built in beside Keystone's own and people sign in. */
const INTERN_APPS = internAppsModules.map((m) => m.id);

/** The installed screens as this build shows them: every one in a beta build, otherwise the unreleased coming soon. */
export function shippedModules(beta: boolean, internApps = false): ModuleDef[] {
  return builtInModules.map((m) => {
    if (HIDDEN.includes(m.id) || (!internApps && INTERN_APPS.includes(m.id))) return { ...m, hidden: true };

    return beta || RELEASED.includes(m.id) ? m : comingSoon(m);
  });
}
