import type { Connector } from '@keystone/core';
import logo from './logo.png';

// The interns' systems (Deign86/apg-onboarding-system): APG Onboard, the interns' onboarding records; APG Certify, their
// certificates; and APG Daily Progress, their daily work and its reports. They are web apps served from one office
// computer behind one HR sign-in, so the shortcut opens their "Choose a system" page in the browser, where HR signs in
// once and picks one.

/** Where the systems are served when the build names nowhere else: Onboard's port on this computer. */
export const DEFAULT_ADDRESS = 'http://localhost:4310';

/** The Choose a system page at an address such as http://apg-office:4310 (a trailing slash or path is dropped). */
export function systemsPage(address: string): string {
  const url = new URL(address.trim() || DEFAULT_ADDRESS);

  return `${url.origin}/systems`;
}

/**
 * The shortcut, for the address the systems are served at. The composition root passes the address from the build
 * (VITE_INTERN_SYSTEMS_URL); a computer is a build setting, never written in the code.
 */
export function internSystemsConnector(address: string = DEFAULT_ADDRESS): Connector {
  const page = systemsPage(address);

  return {
    id: 'intern-systems',
    name: 'Intern Systems',
    logo,
    open: ({ system }) => system.openUrl(page),
  };
}
