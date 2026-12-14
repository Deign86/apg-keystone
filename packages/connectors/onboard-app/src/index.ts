import { webAppShortcut, type Connector } from '@keystone/core';
import logo from './logo.png';

// APG Onboard (Deign86/apg-onboarding-system, Rainier's app): HR's record of each OJT intern, their requirements,
// hours and Google reviews, with APG Certify beside it. It is a web server with its own admin and staff accounts, run on
// an office PC (port 4310) or wherever IT hosts it, so its shortcut on Home opens it in the browser, at the address this
// build of Keystone was given (VITE_ONBOARD_APP_URL, docs/adr/0069). Keystone's own Interns screen
// (packages/modules/interns, docs/adr/0064) is where its records are being brought in; the shortcut keeps the app
// itself in reach while that goes on.

export const ONBOARD_APP_NAME = 'APG Onboard';

export function onboardAppConnector(address: string | undefined): Connector {
  return {
    id: 'onboard-app',
    name: ONBOARD_APP_NAME,
    logo,
    ...webAppShortcut({ name: ONBOARD_APP_NAME, address }),
  };
}
