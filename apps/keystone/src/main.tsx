import { createRoot } from 'react-dom/client';
import { sentenceOf, SERVICES } from '@keystone/core';
import { App, buildRegistry, documentLayout, KeystoneStore, opensFor, type Platform } from '@keystone/kit';
import { watchLook, watchTouch } from '@keystone/ui';
import { connectors } from './connectors';
import { SignIn, StartFailed } from './Gate';
import { forgetPerson, lastPersonHere, lastPersonIn, rememberPerson } from './last-person';
import { shippedModules } from './modules';
import { roles } from './roles';
import { detectPlatform } from './platform';
import { cloudPlatform } from './platform/cloud';
import { firebaseConfig, firebaseEmulators, hasInternApps, isBeta } from './platform/config';
import { internApps } from './platform/intern-apps';
import { cloudSession, unusedTooLong, webStorageLog } from './platform/session';
import './styles.css';

// The composition root: with modules.ts, connectors.ts and roles.ts, the only place that names every part.
async function start() {
  // A phone or tablet gets controls a finger can hit, the sign-in screen too.
  watchTouch();
  // In the theme, sizes and contrast chosen on this device (docs/adr/0085).
  watchLook();
  const root = createRoot(document.getElementById('root')!);
  // A screen not released yet says "Coming soon" outside a beta build (docs/adr/0017). A member with a role sees only
  // the screens it opens (docs/adr/0072).
  // The interns' apps are in the menu only where they are built in, and share Keystone's sign-in (docs/adr/0088).
  const options = firebaseConfig(import.meta.env);
  const withInterns = !!options && hasInternApps(import.meta.env);
  const registry = buildRegistry(shippedModules(isBeta(import.meta.env), withInterns), connectors, roles);

  for (const r of registry.refused) console.warn(`Keystone left out ${r.id}: ${r.reason}`);
  let platform: Platform = await detectPlatform();
  let explain: (cause: unknown) => string = sentenceOf;
  let signOut: (() => void) | undefined;
  let signedInAs: (() => Promise<Platform>) | undefined;
  // What the roles open now, once read from the cloud with the member (docs/adr/0095).
  let shown = registry;
  // The email just signed in with, when this device is to remember whose it is (docs/adr/0086).
  let toRemember: string | undefined;

  // A build with a Firebase project keeps the records in the cloud, behind a sign-in (docs/adr/0009). The SDK is
  // loaded only then.

  if (options) {
    const { openFirebase } = await import('./platform/firestore');
    const layout = documentLayout(registry.modules);
    // What the CEO may give a member: the attendance tracker's admins (docs/adr/0030), a screen of one's own
    // (docs/adr/0059), and a role besides staff (docs/adr/0072).
    const cloud = openFirebase(options, firebaseEmulators(import.meta.env), layout, registry.grants, registry.roles);
    const local = platform;
    const session = cloudSession(() => cloud.signOut().then(() => location.reload()));

    // Last used here longer ago than Keystone may sit unused (closed, or the computer asleep): ask for the account again
    // (docs/adr/0012).
    if ((await cloud.signedIn()) && unusedTooLong(webStorageLog, Date.now())) await cloud.signOut();

    if (!(await cloud.signedIn())) {
      await new Promise<void>((signedIn) => root.render(<SignIn
        last={lastPersonIn(lastPersonHere.get())}
        signIn={async (email, password, remember) => {
          await cloud.signIn(email, password);

          if (remember) toRemember = email;
          else forgetPerson();
          session.used(Date.now());
          signedIn();
        }}
        sendReset={(email) => cloud.sendPasswordReset(email)}
      />));
    }

    // Who is signed in decides what they read and may do (docs/adr/0011), so it is read before the records. The owner
    // makes everyone else's account from Keystone (docs/adr/0014): the platform offers that as the accounts service.
    signedInAs = async () => {
      const who = await cloud.member();

      shown = { ...registry, roles: cloud.roles() };

      // Kept files go to the cloud with the records, so every member opens them (docs/adr/0064). A build whose project
      // has no Storage keeps none: a file on one computer would be missing from everyone else's.
      const { storedFiles: _onThisComputer, ...here } = local;

      return {
        ...cloudPlatform(here, cloud.remote, layout, who), session,
        provides: { [SERVICES.accounts]: cloud.accounts(who), [SERVICES.roles]: cloud.rolesDesk(who), [SERVICES.listingOwners]: cloud.listingOwners, [SERVICES.ownerTexts]: cloud.ownerTexts, [SERVICES.signReader]: cloud.signReader, [SERVICES.letterReasons]: cloud.letterReasons, [SERVICES.claudeKey]: cloud.claudeKey, ...(withInterns && { [SERVICES.internApps]: internApps }) },
        ...(withInterns && { watchInterns: (onChange) => cloud.watchInterns(opensFor({ id: 'onboard' }, who, shown.roles), onChange) }),
        ...(cloud.files && { storedFiles: cloud.files }),
      };
    };

    explain = cloud.explain;
    signOut = () => void session.signOut();
  }

  let store: KeystoneStore;

  try {
    if (signedInAs) platform = await signedInAs();
    store = await KeystoneStore.open(platform, registry.modules.flatMap((m) => (m.onOpen ? [m.onOpen] : [])));
  } catch (e) {
    console.error(e);
    root.render(<StartFailed reason={explain(e)} onRetry={() => location.reload()} onSignOut={signOut} />);

    return;
  }

  // Only once Keystone has opened for them: an account the records refuse is not one to welcome back.
  if (toRemember && platform.who) rememberPerson({ name: platform.who.name, email: toRemember });

  // A change is written 250 ms after it is made. Hiding or leaving the page (a reload, closing the window) writes it
  // at once, so a save made just before is not lost. In the cloud, a save the page closed on before the cloud confirmed
  // it is noted on this computer and written on the next start (platform/pending.ts, docs/adr/0013).
  addEventListener('pagehide', () => void store.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void store.flush();
  });
  root.render(<App store={store} registry={shown} />);
}

void start();
