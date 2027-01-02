# Keystone on Firebase

How to set up the Firebase project that holds Keystone's records (docs/adr/0009). A build without the
`VITE_FIREBASE_*` variables ignores all of this and keeps its records on the computer. The web app on Vercel uses the
same project: docs/WEB.md says what to set there.

## With Claude Code and the Firebase MCP server

`.mcp.json` lists the Firebase MCP server (`npx -y firebase-tools@latest mcp`). It acts as whoever is signed in to the
Firebase CLI on that machine, so it works in a local Claude Code session, not in a cloud one:

```bash
npx -y firebase-tools@latest login
```

Then ask Claude to do the steps below. The server can create the project and the web app, read the web config, set
up Auth and Firestore, and deploy `firestore.rules`.

## The steps

1. **Project:** create one under APG's Google account (for example `apg-keystone`), not a personal one.
2. **Web app:** add a Web app to the project. Its config gives the four values for `apps/keystone/.env.local` (copy
   `apps/keystone/.env.example`): `apiKey`, `projectId`, `appId`, and optionally `authDomain`.
3. **Auth:** turn on the Email/Password sign-in method (`firebase.json` declares it, so
   `npx -y firebase-tools@latest deploy --only auth` does this). Add the first CEO's account under
   Authentication › Users; the CEO makes everyone else's in Keystone (step 8). Keystone makes an account as a
   sign-up, so leave sign-up allowed (on a project upgraded to Identity Platform: Authentication › Settings › User
   actions › Enable create). An account the CEO did not make opens nothing: only members open the records.
   **Forgot password?** emails a link from Firebase (docs/adr/0016): set the project's public-facing name to
   `Keystone` (Project settings › General), and, if you like, the sender name and wording under Authentication ›
   Templates › Password reset.
4. **Firestore:** create the database in production mode, in `asia-southeast1` (Singapore), the region nearest
   Manila. The region cannot be changed later.
5. **Rules:** deploy them from the repository root:

   ```bash
   npx -y firebase-tools@latest deploy --only firestore:rules --project <project id>
   ```

   `.firebaserc` names `apg-keystone` as the default project, so `--project` is only needed for another one.

6. **Files (Blaze):** Keystone keeps files beside the records, such as an intern's scanned papers, in Firebase
   Storage (docs/adr/0064). Storage needs the Blaze (pay as you go) plan. Then, from the repository root:
   - Storage › Get started, in the same region as Firestore. The default bucket is `<project id>.firebasestorage.app`;
     set `VITE_FIREBASE_STORAGE_BUCKET` only for another.
   - Deploy the rules: `npx -y firebase-tools@latest deploy --only storage --project <project id>`. Only members open
     or keep a file, as for the records.
   - Let the browser read files' bytes: `gcloud storage buckets update gs://<project id>.firebasestorage.app
     --cors-file=storage.cors.json`. It allows only reading; what is read is still decided by the rules.

   Without Storage, Keystone still opens: the record says files cannot be kept, and everything else works.
7. **Functions (Blaze):** Keystone's own server (`apps/server`, docs/adr/0101), which asks Claude to draft texts, read photos of signs and draft an excuse letter. From the repository
   root, after `npm ci`:

   ```bash
   npx -y firebase-tools@latest deploy --only functions:keystone --project <project id>
   ```

   Always name `functions:keystone`: List-It's functions are in the same project. Deploy again after a change to `apps/server`; a merge does
   not. Then the CEO or IT pastes a Claude API key in **Settings › Claude API Key**. Without the functions, Keystone works and nothing is drafted.
8. **Members:** in Firestore, create `keystone/apg/members/<uid>` for the first CEO, with the uid from
   Authentication › Users, and the fields `role` (`owner`, which Keystone shows as CEO; docs/adr/0022), `name` and
   `email`. `name` is how Keystone shows the
   person (who asked for funds, who decided); each member changes their own afterwards on **Settings › My Profile**
   (docs/adr/0020). After that, the CEO makes each staff member's account in Keystone:
   **Settings › User Accounts › Make account**, with their name, email and the password they first sign in with,
   which the CEO hands over (docs/adr/0014). It makes the sign-in and the member document together. The CEO picks
   the account's role there too, and changes it later with **Change role…** on its row: `staff`, or a role Keystone
   names, saved as its id (`it-intern` for IT, `hr`, `marketing`, `intern`, `hr-intern`), which opens only its
   own screens and connected systems (docs/adr/0072, 0092). A role Keystone does not name opens what staff open.
   What a role opens, and roles of the company's own, are ticked by the CEO and IT on **Settings › Roles**, and kept under
   `keystone/apg/roles` (docs/adr/0095); a member given one of those has its id as `madeRole`. A second CEO, or a CEO made
   staff, is still made here in the console. Every member reads every request for funds
   (docs/adr/0051); only a CEO approves, declines or deletes one (docs/adr/0011).
9. **Start the records:** sign in to a build with the variables set as a CEO. Keystone starts APG's records in
   the cloud, empty: the cloud is their only source, and nothing a computer holds is ever copied in (docs/adr/0018).
   Staff who sign in before then are told the CEO signs in first. Then fill in **Settings › Company Details** (the
   letterhead, signatories, payment instructions) and **Settings › Bank Accounts**; every document prints from them.
   Records kept on a computer by an older build come in only on purpose: back them up there (**Settings › Backup and Data ›
   Back up data…**, in a build without the variables) and restore that file here as a CEO.
10. **Release builds:** add the same four values as repository variables (Settings › Secrets and variables › Actions
   › Variables): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` and
   `VITE_FIREBASE_AUTH_DOMAIN`. The next release then ships with the cloud records. Set them as **Variables**, not
   Secrets: the workflow refuses to make a release without the first three (docs/adr/0017), since such a copy would
   open on "Administrator access" with no sign-in.
11. **On a phone or in a browser:** the web app is served from Vercel only, and Vercel deploys it by itself on every
   merge to `main` (docs/WEB.md, docs/adr/0047). Keystone is not deployed to Firebase Hosting: `firebase.json` has no
   `hosting`, so `firebase deploy` sends only the rules, the sign-in settings and the functions (step 7).

## Good to know

- **The config is not a secret.** It names the project; access is decided by signing in and by `firestore.rules`.
  It still stays out of the code, in `.env.local` (ignored by git) or the Actions variables.
- **Someone leaving:** the CEO removes a staff member in Keystone: **Settings › User Accounts**, the ⋯ menu on
  their row, **Remove…** (docs/adr/0015). That deletes their document under `keystone/apg/members`, and they open
  nothing from then on. Their sign-in stays, since Keystone cannot delete it; turn it off or delete it under
  Authentication › Users if you like. To let them back in, add their document again here with their uid, `role` and
  `name`: making an account with the same email in Keystone is refused while the sign-in exists. A CEO is removed
  here, by deleting their document.
- **Passwords:** anyone signed in changes their own on **Settings › My Profile › Change password**, after typing
  the current one. A forgotten one is reset from the sign-in screen with **Forgot password?**: Firebase emails a link
  to choose a new one, from `noreply@<project id>.firebaseapp.com`, so tell people to look in spam (docs/adr/0016).
- **Signing out:** "Sign out" is in the rail. Keystone also signs out by itself after 10 minutes unused, with a
  minute's warning, and asks for the account again when it is opened after sitting unused that long (docs/adr/0012).
- **API key restrictions:** if you restrict the key to websites, allow `tauri://localhost`, `http://tauri.localhost`,
  `http://127.0.0.1:5174` (development) and the Vercel address (docs/WEB.md), or leave it unrestricted and
  rely on the rules.
- **Turning it off:** build without the variables, by hand (`npm run build`); a release cannot be made without
  them. Each computer then opens the copy its last save left in `state.json`.
- **Starting over:** delete the `keystone/apg` document and its collections, but not `members`. The CEO's next
  sign-in starts the records again, empty.
- **Rules:** deploy `firestore.rules` after changing them (step 5), and `storage.rules` likewise (step 6). Only a CEO
  starts the records and changes `keystone/apg/company/details`, which every document prints, payment instructions
  included.
- **The ID register:** the Alpha Premier ID Maker (Deign86/apg-id-creator) keeps the register of issued employee IDs
  in this project, under `keystone/apg/idreg`, and HR signs in to it with their Keystone account (docs/adr/0025).
  Keystone writes nothing there, and reads interns' cards on User Accounts (docs/adr/0083). A member may edit or remove a card from the ID Maker (docs/adr/0078). Its rules are in `firestore.rules` with the rest: deploy them (step 5) before
  an ID Maker release that uses them. Removing someone in User Accounts also stops them issuing IDs.
- **A kiosk's device account:** the attendance tracker (Deign86/alpha-premier-attendance) takes new interns from the
  register with its own account, which is not a member (docs/adr/0026). To give a kiosk one: Authentication → Add
  user (an email and a password for that kiosk), copy its UID, then in Firestore add the document
  `keystone/apg/devices/<UID>` with one field, `name` (text, for example `Attendance kiosk`). That account reads issued
  IDs, and writes and reads the kiosk's records. To stop a kiosk, delete its `devices` document or disable the account.
- **The attendance records:** the kiosk keeps its records under `keystone/apg/att_…`, and each TIN and bank account
  number apart under `keystone/apg/attprivate_…` (docs/adr/0027, 0028). The kiosk writes and reads them; besides it
  an owner can read them, and an **attendance admin** (User Accounts) reads the days, the bathroom key log and the payroll,
  which the attendance tracker's web version shows (docs/adr/0112). Publish the rules before that website. A kiosk with an empty database fills itself from
  here. Corrections are made on the kiosk: a document edited here by hand is overwritten when its row next changes.
- **Excuse letters** (docs/adr/0084): each is a document under `keystone/apg/el`, read only by the people on it, an owner, and
  whoever the CEO makes an **Excuse letters approver** in User Accounts, and HR's interns by their role. Publish the rules before the merge that brings
  them: the web app goes live with it, and Keystone does not open when a list it reads is refused.
- **Employees' days and pay** (docs/adr/0090): days are in `keystone/apg/dtr`, which every member reads and records; pay is in
  `keystone/apg/pay`, which only the CEO, and whoever the CEO makes a **Payroll user** in User Accounts, reads or writes. Publish the
  rules before the merge that brings them.
- **Property Leads** (docs/adr/0096): each lead is a document under `keystone/apg/tarps`, which every member reads, writes and deletes, and its
  photos are under `files/tarps/`, which `storage.rules` open already. Publish `firestore.rules` before the merge that brings them.
- **The Claude API key** (docs/adr/0101): in `keystone/apg/secrets/claude`, which the rules open to nobody. The functions read it; so does anyone who opens
  this console, so never open that document in front of somebody. List-It, Post-It and the website ask Claude with it through `claudeForSystems`
  and never hold it (docs/adr/0104). What each has spent is in `keystone/apg/claude-use/<system>-<month>`.
- **Clients' contracts and documents** (docs/adr/0100): on the client's record under `keystone/apg/dir`, with their files under `files/directory/`, which
  `storage.rules` open only to the roles the Directory opens for. Publish `storage.rules` before the merge that brings them.
- **Proofs of payment** (docs/adr/0110): on the statement under `keystone/apg/bs`, with their files under `files/billing/`, which `storage.rules` open
  only to the roles Billing Statements opens for. Publish `storage.rules` before the merge that brings them.
- **What connects an intern's systems** (docs/adr/0083): the kiosk writes interns' hours from the INTERN DTR sheet under
  `keystone/apg/internhours`, and APG Onboard their last days under `keystone/apg/internended`. Publish the rules
  before a release of either that uses them.
- **APG Intern Systems' records:** the interns' systems as a desktop app (Deign86/apg-onboarding-system) sign in with a
  member's own Keystone account and keep their records under `keystone/apg/isys_…`; APG Daily Progress's are
  `isys_progress/head` and the parts of its text (docs/adr/0070), with each task also saved on its own under
  `isys_progress_tasks` as it changes, stamped with the server's time and never deleted (docs/adr/0074); APG Onboard's
  and APG Certify's are `isys_onboard` and `isys_certify` with their files under Storage `files/isys-…`
  (docs/adr/0071). Any member reads and saves them, except Onboard's, Certify's and the interns' links: only the CEO, staff, and
  HR's and IT's interns (docs/adr/0088). Keystone reads none of them, only the short lists the apps share, `isys_shared`:
  names and counts. An approved excuse letter tells them its days in `excused/<no>`, never the reason. Until the rule for `isys_progress_tasks` is
  published, Daily Progress saves its records whole, as before.
- **Interns' links:** the one thing anyone else reaches. An intern's link from the desktop app opens a page on the
  project's Firebase Hosting. The intern signs in there with the email address on their record, from a link Firebase
  emails them (Authentication › Sign-in method › Email/Password › **Email link** must be on). Then the page reads
  `isys_links/<token>` while it is open and adds the intern's requests to its inbox, with files under Storage
  `intake/<token>/` (docs/adr/0071). The link alone opens nothing; only members who open Onboard list links or read what was sent.
  The app's own `release.yml` needs the same `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID` and
  `VITE_FIREBASE_APP_ID` as Actions variables of its repository.
- **List-It's server:** List-It (imainzed5/apg-list-it) is moving its server into this project, sharing the sign-in
  and the roles (docs/adr/0073). It has its own Firestore database `list-it`, bucket `apg-keystone-list-it`, service
  account `list-it-functions@…` and functions codebase `list-it`, deployed from its own repository, never from here.
  One of its functions, `keystoneMember`, runs when a member document changes and gives that account List-It's `role`
  custom claim. So a member's `role` is read there too: don't rename a role's id, set custom claims without keeping
  the `role` already there, or name List-It's database, bucket or codebase in this repository's `firebase.json`.
  Nothing of it is deployed yet.
- **Tests never touch the project.** The end-to-end cloud suite (`npm run test:e2e:cloud`, `e2e/cloud/`) runs the
  cloud build against the Firebase Auth, Firestore and Storage emulators with `firestore.rules` and `storage.rules`,
  as the demo project `demo-keystone`, which exists only in the emulators. A build connects to emulators only for a
  `demo-` project (`VITE_FIREBASE_AUTH_EMULATOR`, `VITE_FIREBASE_FIRESTORE_EMULATOR`,
  `VITE_FIREBASE_STORAGE_EMULATOR` and `VITE_FIREBASE_FUNCTIONS_EMULATOR`, set by `e2e.cloud.config.ts`), so the variables can never point a real build at
  one. Behind an HTTPS proxy, run the suite with `HTTPS_PROXY` unset: the Storage emulator asks the Firestore one who
  is a member through it, and a proxy that refuses local addresses makes every file refused.
