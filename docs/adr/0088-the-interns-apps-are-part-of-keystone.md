# 0088. The interns' apps are part of Keystone

Status: Proposed · Date: 2026-12-25 · Adds to 0007, 0070 and 0084, and changes who opens APG Onboard (0070, 0071)

## Context

- APG Onboard, Daily Progress and Certify (`Deign86/apg-onboarding-system`) already sign in with a Keystone account and keep
  their records in Keystone's Firebase project, but as a desktop app of their own: a second install, a second sign-in, and
  nothing in Keystone says what waits there.
- Any member could open Onboard, which holds interns' medical papers, and Certify, which works from the same records.
- The owner wants one connected system, and the interns' apps to keep their own look. A trial with made-up accounts worked in a
  browser and in the Windows desktop app.

## Decision

- **The apps are pages beside Keystone's own, at `/interns`.** `scripts/intern-apps.mjs` builds them from a checkout of their
  repository into `apps/keystone/public/interns` (never committed). Same address, so Firebase's session is the same one: nobody
  signs in twice, signing out of one signs out of both, and work in either counts as use (0012).
- **What ships names one version of them.** `apps/keystone/intern-apps.json` holds a whole commit id of their repository.
  The installers (`.github/workflows/keystone.yml`) and the website (`vercel.json`, `build:shipped`) fetch it and install its packages as its own lock
  file names them, running none of their install scripts. A change there reaches Keystone when that id is changed here, in a pull
  request whose `npm run test:e2e:shipped` opens their real pages in the built site.
- **A build without them is as before.** `vite.config.ts` says whether they are there (`VITE_INTERN_APPS`). Without them, or
  with no sign-in, the three entries are hidden. The Intern Systems shortcut is on Home either way (0099; until Dec 29, 2026 it went when they were there).
- **Three entries under Interns** in the rail, one package (`packages/modules/intern-apps`): they are one connected system. An
  entry leaves Keystone for the app's page (`away` on `ModuleDef`), through `SERVICES.internApps`, which the platform offers.
- **The three share one page** since Dec 26, 2026. Each opens once and is kept as it was left, so a tab only changes what is
  shown. How is in their repository (`docs/DESKTOP.md`); `e2e/shipped/switching.e2e.ts` holds it here.
- **Onboard and Certify open for the CEO, staff, and HR's and IT's interns.** `firestore.rules` and `storage.rules` hold it
  (`opensOnboard`), `roles.ts` shows it. Certify first stayed open to everyone; the owner closed it the same day, as the two
  are one job on the same records. Daily Progress stays open to every member.
- **They share short lists, not records.** `isys_shared` holds `roster` (names, for Daily Progress), `onboard` (what waits on
  HR, read only by those who open Onboard) and `progress` (how many are in today). Names and counts: never a paper, an
  intern's hours or a reason. Keystone hears them live (`Platform.watchInterns`), hands them to parts as `ctx.interns`, and
  saves none of it.
- **An approved excuse letter tells its days.** A module's documents may say what others are told of a record (`shares` on
  `RecordDocuments`), written in the same batch. For a letter (0084) that is `excused/{no}`: who and when, never why, and only
  once approved. The interns' apps mark the day. An intern's pace is still counted as before: HR has not decided otherwise.
- **Who signs certificates is named once, in Company Details**, for the four positions Certify's designs have, with the
  signatures already kept there. A position left blank uses Certify's own. Only the CEO changes them.

## Consequences

- **The rules must be published before a build with the apps ships,** and publishing them closes Onboard and Certify to accounting and
  marketing interns at once, in the desktop app too.
- Until a build of the interns' apps that shares the roster has opened Onboard once, Daily Progress asks people outside Onboard
  to type a name.
- Letters approved before this have told nothing, so their days are not marked.
- What waits is as fresh as the last computer that had Onboard open.
- A build with no Firebase project (a pull request's preview on Vercel) has no sign-in, so it goes without them.
- A release needs their repository to be reachable: if it cannot be fetched, the build fails and nothing is released.
- The installers and the website grow by about 9 MB.
- The desktop app's content policy lets in Google Fonts, Firebase Storage and PDF previews, which those pages use.
