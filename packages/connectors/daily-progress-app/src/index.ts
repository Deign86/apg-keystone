import { webAppShortcut, type Connector } from '@keystone/core';
import logo from './logo.png';

// The APG Daily Progress Report (Deign86/apg-daily-progress-report, Ishii's app): the interns' daily tasks, listings
// and inquiries, and their school and turnover reports. It is a web app with its own sign-in, so its shortcut on Home
// opens it in the browser, at the address this build of Keystone was given (VITE_DAILY_PROGRESS_APP_URL, docs/adr/0069).
// Keystone's own Daily Progress screen (packages/modules/daily-progress) is where its work is being brought in; the
// shortcut keeps the app itself in reach while that goes on.

export const DAILY_PROGRESS_APP_NAME = 'APG Daily Progress Report';

export function dailyProgressAppConnector(address: string | undefined): Connector {
  return {
    id: 'daily-progress-app',
    name: DAILY_PROGRESS_APP_NAME,
    logo,
    ...webAppShortcut({ name: DAILY_PROGRESS_APP_NAME, address }),
  };
}
