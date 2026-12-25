import { EmptyState, Panel, ScreenHeader } from '@keystone/ui';
import { useEffect } from 'react';
import { SERVICES } from '@keystone/core';
import { useModuleApp, type ModuleApp, type ModuleDef } from '@keystone/kit';
import { Award, ClipboardCheck, ListChecks } from 'lucide-react';
import certifyLogo from './certify.png';
import onboardLogo from './onboard.png';
import progressLogo from './progress.png';
import { certifyStat, certifyWaiting, internsFound, onboardStat, onboardWaiting, progressStat, recordAt, waitingFor } from './rules';

const openAt = (app: ModuleApp, at: string) => app.service(SERVICES.internApps)?.open(at);

/** Leaves for the app's own page as it opens. Seen only where this Keystone has none: nobody signs in, or a development build. */
function leavingFor(title: string, at: string) {
  return function Leaving() {
    const apps = useModuleApp().service(SERVICES.internApps);

    useEffect(() => apps?.open(at), [apps]);

    return (
      <>
        <ScreenHeader eyebrow="Interns" title={title} line={apps ? 'Opening…' : 'This copy of Keystone does not have the interns’ apps.'} />
        {!apps && <Panel><EmptyState text={`${title} opens here in Keystone’s own app and on its website, once you are signed in.`} /></Panel>}
      </>
    );
  };
}

/** APG Onboard, for whoever its own rules let in (firestore.rules › opensOnboard, roles.ts). */
const onboardModule: ModuleDef = {
  id: 'onboard',
  title: 'Onboard',
  blurb: 'Each intern’s requirements, OJT hours and APG ID.',
  order: 10,
  section: 'interns',
  icon: ClipboardCheck,
  logo: onboardLogo,
  away: true,
  onHome: true,
  stat: onboardStat,
  waiting: onboardWaiting,
  openWaiting: (no, app) => {
    const intern = waitingFor(app.ctx, no);

    openAt(app, intern ? recordAt(intern) : '/onboard');
  },
  finds: internsFound,
  openFound: (id, app) => openAt(app, `/onboard/interns/${id}`),
  Screen: leavingFor('Onboard', '/onboard'),
};

const progressModule: ModuleDef = {
  id: 'progress',
  title: 'Daily Progress',
  blurb: 'Each day’s tasks, listings and inquiries per intern.',
  order: 11,
  section: 'interns',
  icon: ListChecks,
  logo: progressLogo,
  away: true,
  onHome: true,
  stat: progressStat,
  Screen: leavingFor('Daily Progress', '/progress'),
};

/** APG Certify, for the same members as Onboard: it makes certificates from the same records. */
const certifyModule: ModuleDef = {
  id: 'certify',
  title: 'Certify',
  blurb: 'Certificates of Completion and awards.',
  order: 12,
  section: 'interns',
  icon: Award,
  logo: certifyLogo,
  away: true,
  onHome: true,
  stat: certifyStat,
  waiting: certifyWaiting,
  openWaiting: (no, app) => {
    const intern = waitingFor(app.ctx, no);

    openAt(app, intern ? `/certify/interns/${intern.id}/completion` : '/certify');
  },
  Screen: leavingFor('Certify', '/certify'),
};

/** The three apps, each an entry of its own in the menu: one connected system, so one package (docs/adr/0087). */
export const internAppsModules: ModuleDef[] = [onboardModule, progressModule, certifyModule];
