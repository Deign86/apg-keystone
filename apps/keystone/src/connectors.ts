import type { Connector } from '@keystone/core';
import { attendanceConnector } from '@keystone/connector-attendance';
import { brandingStudioConnector } from '@keystone/connector-branding-studio';
import { idMakerAppConnector } from '@keystone/connector-id-maker-app';
import { internSystemsConnector } from '@keystone/connector-intern-systems';
import { websiteConnector } from '@keystone/connector-website';

/**
 * The connected systems. Each is its own package (packages/connectors/<id>); to remove
 * one, delete its line here and its entry in this app's package.json. Order is display
 * order.
 */
export const connectors: Connector[] = [
  attendanceConnector,
  idMakerAppConnector,
  brandingStudioConnector,
  websiteConnector,
  // APG Onboard, APG Certify and APG Daily Progress, at the address this build names (docs/adr/0069).
  internSystemsConnector(import.meta.env.VITE_INTERN_SYSTEMS_URL || undefined),
];
