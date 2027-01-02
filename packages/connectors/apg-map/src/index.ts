import type { Connector } from '@keystone/core';
import logo from './logo.png';

// The APG map: every available listing on a map. It is List-It's own (Deign86/apg-list-it-app, its D377 and D401), at an
// address that opens straight on it, and it asks for a Keystone account first (docs/adr/0114).

const APG_MAP = 'https://listit.alphapremiergroup.com/#/map';

export const apgMapConnector: Connector = {
  id: 'apg-map',
  name: 'APG Map',
  logo,
  open: ({ system }) => system.openUrl(APG_MAP),
};
