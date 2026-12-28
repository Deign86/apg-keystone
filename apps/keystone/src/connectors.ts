import type { Connector } from '@keystone/core';
import { attendanceConnector } from '@keystone/connector-attendance';
import { brandingStudioConnector } from '@keystone/connector-branding-studio';
import { idMakerAppConnector } from '@keystone/connector-id-maker-app';
import { internSystemsConnector } from '@keystone/connector-intern-systems';
import { listItConnector } from '@keystone/connector-list-it';
import { postItConnector } from '@keystone/connector-post-it';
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
  internSystemsConnector,
  listItConnector,
  postItConnector,
];

/** The connected systems as this build shows them: where the interns' apps are in Keystone's own menu (docs/adr/0088), not the desktop app too. */
export const shippedConnectors = (internApps: boolean): Connector[] => (internApps ? connectors.filter((c) => c !== internSystemsConnector) : connectors);
