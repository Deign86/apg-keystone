import type { Connector } from '@keystone/core';
import { attendanceConnector } from '@keystone/connector-attendance';
import { brandingStudioConnector } from '@keystone/connector-branding-studio';
import { dailyProgressAppConnector } from '@keystone/connector-daily-progress-app';
import { idMakerAppConnector } from '@keystone/connector-id-maker-app';
import { onboardAppConnector } from '@keystone/connector-onboard-app';
import { websiteConnector } from '@keystone/connector-website';

/** The addresses of the served apps, from this build's variables (apps/keystone/.env.example, docs/adr/0069). */
const env: Record<string, string | boolean | undefined> = import.meta.env;

function address(name: string): string | undefined {
  const value = env[name];

  return value === true || value === false ? undefined : value;
}

/**
 * The connected systems. Each is its own package (packages/connectors/<id>); to remove
 * one, delete its line here and its entry in this app's package.json. Order is display
 * order.
 */
export const connectors: Connector[] = [
  attendanceConnector,
  idMakerAppConnector,
  brandingStudioConnector,
  onboardAppConnector(address('VITE_ONBOARD_APP_URL')),
  dailyProgressAppConnector(address('VITE_DAILY_PROGRESS_APP_URL')),
  websiteConnector,
];
