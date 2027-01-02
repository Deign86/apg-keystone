# Architecture Decision Records

One short file per significant decision, in Michael Nygard's format: **Title, Status, Context, Decision,
Consequences**.

- **Status** is Proposed, Accepted, Deprecated, or Superseded by NNNN.
- **Never delete a record.** When a decision changes, write a new record and mark the old one Superseded.
- **Write one when a change** touches the kernel, adds or removes a part, changes the saved state's format, or
  changes how Keystone talks to another system.

| # | Decision | Status |
|---|---|---|
| [0001](0001-one-codebase-tauri-react-typescript.md) | One codebase: Tauri 2 + React + TypeScript | Accepted |
| [0002](0002-modular-first-kernel-and-parts.md) | Modular-first: a fixed kernel and removable parts | Accepted |
| [0003](0003-keep-the-prototype-state-schema.md) | Keep the prototype's saved-state schema | Accepted |
| [0004](0004-integrate-through-what-systems-expose.md) | Integrate other APG systems only through what they already expose | Superseded by 0007 |
| [0005](0005-one-package-per-module-and-connector.md) | One package per module and connector, and named services between them | Accepted |
| [0006](0006-keystone-updates-itself.md) | Keystone updates itself from its signed GitHub releases | Accepted |
| [0007](0007-connected-systems-are-shortcuts.md) | Connected systems are shortcuts to their apps | Accepted |
| [0008](0008-employee-timekeeping-and-payroll.md) | Employee timekeeping and payroll live in Keystone | Accepted |
| [0009](0009-keystone-records-in-firebase.md) | Keystone's records live in Firebase | Accepted; moving records in superseded by 0018 |
| [0010](0010-bank-accounts.md) | Bank accounts are their own part, and statements pick one through a service | Accepted; the reference account superseded by 0018 |
| [0011](0011-requests-for-funds.md) | Requests for funds, decided by the owner | Accepted |
| [0012](0012-signing-out-and-the-idle-timeout.md) | Signing out, and signing out when Keystone sits unused | Accepted |
| [0013](0013-a-save-the-cloud-never-confirmed.md) | A save the cloud never confirmed is written on the next start | Accepted |
| [0014](0014-the-owner-makes-accounts.md) | The owner makes accounts in Keystone | Accepted |
| [0015](0015-the-owner-removes-staff-accounts.md) | The owner removes staff accounts in Keystone | Accepted |
| [0016](0016-changing-and-resetting-a-password.md) | Changing your password, and resetting a forgotten one | Accepted |
| [0017](0017-releases-sign-in-and-screens-coming-soon.md) | Releases always sign in, and screens not released yet say "Coming soon" | Accepted; what a screen coming soon shows superseded by 0019 |
| [0018](0018-the-records-are-the-only-source.md) | What was saved is the only source: no records, company details or accounts built in | Accepted; the company's own details superseded by 0023 |
| [0019](0019-coming-soon-screens-show-behind-a-notice.md) | Screens coming soon show behind a notice | Accepted |
| [0020](0020-changing-your-own-name.md) | Changing your own name, on Profile | Accepted |
| [0021](0021-a-home-figure-can-count-the-others-contributions.md) | A Home figure can count what the other modules contribute | Accepted |
| [0021](0021-expenses-and-fund-transfer-requests.md) | A request lists its expenses, and an approved transfer makes a fund transfer request | Accepted |
| [0022](0022-the-ceo-approves-their-own-vouchers.md) | The owner is the CEO, and the CEO's own vouchers need no approval | Accepted |
| [0023](0023-the-company-itself-is-built-in.md) | The company itself is built in | Accepted |
| [0024](0024-a-voucher-payee-is-typed.md) | A voucher's payee is typed | Accepted |
| [0025](0025-the-id-register-is-kept-in-keystones-project.md) | The register of issued employee IDs is kept in Keystone's Firebase project | Accepted |
| [0026](0026-a-kiosk-reads-the-id-register-as-a-device.md) | A kiosk reads the ID register as a device, not a member | Accepted |
| [0027](0027-the-attendance-kiosk-keeps-a-copy-of-its-records-here.md) | The attendance kiosk keeps a copy of its records here | Accepted, changed by 0028 |
| [0028](0028-the-attendance-records-live-here.md) | The attendance records live here; the kiosk keeps a working copy | Accepted |
| [0029](0029-keystone-installs-the-connected-apps.md) | Keystone installs the connected apps, and updates the one that cannot update itself | Accepted, changed by 0031 and 0035 |
| [0030](0030-the-ceo-names-attendance-admins.md) | The CEO names who opens the attendance tracker's admin screens | Accepted |
| [0031](0031-a-start-that-cannot-read-the-records-stops.md) | A start that cannot read the saved records stops and says why | Accepted |
| [0032](0032-a-module-owns-its-id-statuses-and-references.md) | A module owns its id, its statuses and what it refers to | Accepted |
| [0033](0033-accounts-are-a-service-the-platform-provides.md) | Accounts are a service the platform provides, and a connector says what the CEO may give a member | Accepted |
| [0034](0034-a-sheets-layout-is-defined-once.md) | A sheet's layout is defined once, and a paper composes its own letterhead | Accepted |
| [0035](0035-home-shows-every-connected-apps-update.md) | Home shows every connected app's newer version | Accepted |
| [0036](0036-a-billing-statement-follows-the-company-form.md) | A billing statement follows the company's form, its client is typed, and it withholds 2% or 5% | Accepted |
| [0037](0037-signatories-are-picked-payees-fold-and-any-record-can-go.md) | Signatories are picked from a list, the voucher register folds by payee, and a record in use can be removed | Accepted, the list changed 2026-11-24 |
| [0038](0038-one-letterhead-dated-invoice-numbers-penalty-and-signatures.md) | One letterhead on every paper, dated invoice numbers, a penalty line, and signatures that print themselves | Accepted |
| [0039](0039-lines-on-a-paper-are-banded.md) | The lines on a paper are banded, white and gold | Accepted |
| [0040](0040-statements-of-account-for-leases.md) | Statements of account for leases are a module of their own, upright on one A4 page | Accepted |
| [0041](0041-forms-save-drafts-kept-with-the-records.md) | Forms save drafts, kept with the records; a request's drafts are kept to their author | Accepted |
| [0042](0042-the-paper-shows-where-you-are-typing.md) | The paper shows where you are typing | Accepted |
| [0043](0043-export-pdf-is-the-print-with-its-text.md) | Export PDF is the print, with its text, on as many A4 pages as it takes | Accepted |
| [0044](0044-a-refusal-names-the-fields-it-is-about.md) | A refusal names the fields it is about, and the form marks them | Accepted |
| [0045](0045-signatures-trimmed-centred-resizable-and-no-empty-ewt-line.md) | Signatures are trimmed, centred and resizable, a statement prints no empty EWT line, and Enter adds a line | Accepted |
| [0046](0046-the-id-maker-screen-is-not-installed.md) | The ID Maker screen is not installed; the ID Maker desktop app makes the IDs | Accepted; the screen's code removed by 0079 |
| [0047](0047-keystone-is-also-a-web-app-for-phones-and-tablets.md) | Keystone is also a web app, installable on phones and tablets, served from Vercel | Accepted |
| [0048](0048-every-pdf-is-drawn-as-text.md) | Every PDF is text, on every platform: Keystone draws the paper as text, shapes and its real pictures | Accepted |
| [0049](0049-live-updates-that-recover-and-say-what-arrived.md) | Live updates recover by themselves, and say what arrived and who saved it | Accepted |
| [0050](0050-an-approved-request-is-paid-with-its-receipts.md) | An approved request is paid once its requester uploads the receipts | Accepted |
| [0051](0051-every-member-sees-every-request-for-funds.md) | Every member sees every request for funds, and the CEO can delete one | Accepted |
| [0052](0052-a-member-keeps-their-own-bank-account.md) | A member keeps their own bank account, and their requests for funds start with it | Accepted |
| [0053](0053-repeated-details-fill-themselves.md) | Repeated details fill themselves, and fields offer what was typed before | Accepted |
| [0054](0054-acknowledgement-receipts.md) | Acknowledgement Receipts, on the company's form | Accepted; signatures superseded by 0060 |
| [0055](0055-filled-in-values-print-in-capitals-and-bold.md) | What someone fills in prints in capitals and bold, and a row's boxes line up | Accepted |
| [0056](0056-interns.md) | Interns, brought over from HR's spreadsheet | Accepted; importer superseded by 0057 |
| [0057](0057-interns-without-the-importer.md) | HR keeps the interns in Keystone, with no importer | Accepted |
| [0058](0058-a-sign-in-is-linked-to-a-signature.md) | A sign-in is linked to a signature, and signs with it | Accepted |
| [0060](0060-receipts-sign-with-company-signatures.md) | Acknowledgement receipts sign as every other paper does | Accepted |
| [0061](0061-an-e-signature-tick-per-signatory.md) | An e-signature tick for each signatory, on every signed paper | Accepted |
| [0062](0062-receipts-numbered-by-date-pending-lines-and-two-signatures.md) | Receipts are numbered by their date, list pending particulars, and are signed by both sides | Accepted |
| [0063](0063-payroll-names-and-e-signs-its-signatories.md) | The payroll sheet and payslips name their signatories, with an e-signature tick each | Accepted |
| [0064](0064-onboard-in-keystone-on-firebase.md) | APG Onboard's intern records live in Keystone's Interns module, with their files in Firebase Storage | Accepted |
| [0065](0065-a-typed-payee-a-paper-for-checks-and-who-prints.md) | A request for funds names its payee by typing, prints for a check too, and prints only for its requester and the CEO | Accepted |
| [0066](0066-the-daily-progress-report-comes-into-keystone.md) | The Daily Progress Report comes into Keystone: a day per record, interns from Interns, the old logs brought over once | Accepted |
| [0067](0067-the-school-report-and-the-turnover-keep-the-apps-words.md) | The weekly school report and the turnover document come in as tabs, their words the app's own, kept exactly | Accepted |
| [0068](0068-a-paper-as-a-word-document.md) | A paper as a Word document: the kit writes .docx from blocks; the progress report, the school report and the turnover export Word | Accepted |
| [0069](0069-the-interns-systems-are-a-connected-system.md) | The interns' systems (APG Onboard, APG Certify, APG Daily Progress) are a connected system, opened at an address the build names | Changed by 0070 |
| [0070](0070-the-interns-systems-are-a-desktop-app-on-keystones-firebase.md) | The interns' systems are a desktop app on Keystone's Firebase, like the other connected apps | Accepted; Daily Progress's saves changed by 0074 |
| [0071](0071-onboard-and-certify-in-the-desktop-app-and-interns-links.md) | APG Onboard and APG Certify join the desktop app; an intern's link opens a page on Keystone's Firebase | Accepted |
| [0072](0072-a-role-for-each-departments-interns.md) | A role for each department's interns, which opens only its screens; the CEO gives it in User Accounts, and the systems on the shared sign-in read it | Accepted |
| [0073](0073-list-its-server-in-keystones-firebase-project.md) | List-It's server runs in Keystone's Firebase project, with its own database, bucket and service account, and takes each member's role from Keystone | Accepted |
| [0074](0074-daily-progress-saves-each-task-on-its-own.md) | APG Intern Systems' Daily Progress saves each task on its own, stamped with the server's time and never deleted, so every computer shows the others' changes as they are made | Accepted |
| [0075](0075-the-rail-in-sections.md) | The rail in sections, each screen saying where it sits on its `ModuleDef`, with keys shown while Ctrl is held, Go to a screen, and the person's menu at its foot | Accepted |
| [0076](0076-toasts-keep-off-what-a-person-is-working-on.md) | Toasts show at the bottom of the window and move to the top while the bottom would cover the control a person is using, or its form or panel | Accepted |
| [0077](0077-list-it-is-a-connected-system.md) | APG List-It is a connected system: its shortcut on Home starts the app or opens its download page, and Keystone installs and updates it only on a Mac |
| [0078](0078-an-issued-id-can-be-edited.md) | An issued ID can be edited and removed | Accepted |
| [0079](0079-keystone-has-no-id-screen-of-its-own.md) | Keystone has no ID screen of its own; the ID Maker desktop app makes, corrects and removes IDs, and is updated from Deign86's fork | Accepted |
| [0080](0080-keystones-own-look.md) | Keystone's own look: layered surfaces, amounts that line up, gold only for the main action, what is selected and document numbers; Home as the hub, and Overview with two questions | Proposed |
| [0081](0081-settings-is-one-screen.md) | Settings is one screen at the foot of the rail; each page says on its `ModuleDef` that it is one, and Settings reads them from the registry | Proposed |
| [0082](0082-interns-and-daily-progress-are-hidden.md) | Interns and the Daily Progress Report are hidden: installed, opened by nobody, their records still kept and backed up; APG Intern Systems does their work | Accepted |
| [0083](0083-two-lists-connect-the-systems-an-intern-passes-through.md) | Two short lists connect the systems an intern passes through: hours from the attendance tracker, last days from APG Onboard; the CEO is reminded of a finished intern's account | Accepted |
| [0084](0084-excuse-letters.md) | Excuse letters, for one person or a group, answered by HR and read only by the people on them, HR and the CEO; a module may give members more to do on its screen | Accepted |
| [0085](0085-how-keystone-looks-is-each-devices-own.md) | How Keystone looks and works is each device's own: a light theme, text and display size, contrast, motion, the first screen; kept on the device, never in the records | Proposed |
| [0086](0086-the-sign-in-remembers-who-and-shows-where.md) | The sign-in remembers who used the device last, by name and email, and asks for their password alone; a plain form over a skyline worked out in code | Proposed |
| [0087](0087-an-edited-id-keeps-what-it-said.md) | An edited ID keeps what it said before each edit | Accepted |
| [0088](0088-the-interns-apps-are-part-of-keystone.md) | The interns' apps open inside Keystone, on its sign-in: their own menu section, what waits on Home, excused days and certificate signatories shared; Onboard and Certify only for the CEO, staff, and HR's and IT's interns | Proposed |
| [0089](0089-one-tooltip-of-keystones-own.md) | One tooltip of Keystone's own in place of the browser's: a name in full only while it is cut short, keys set apart, for the keyboard too; lint refuses `title` | Proposed |
| [0090](0090-employees-attendance-and-payroll-as-the-attendance-app-has-them.md) | Timekeeping and Payroll do for employees what the attendance app does for interns: ID cards, late by the started hour after one weekly grace, pay HR can change for one cut-off; pay read only by the CEO and whoever has Payroll | Accepted |
| [0091](0091-post-it-is-a-connected-system.md) | APG Post-It is a connected system: its shortcut on Home starts the app or opens its download page, and Keystone neither installs nor updates it | Accepted |
| [0092](0092-five-kinds-of-account.md) | Five kinds of account: CEO, IT, HR, Marketing and Intern, each with its screens and connected systems; a role's Keystone does not ask for the records it does not open | Accepted |
| [0093](0093-one-scale-of-space-and-corners.md) | One scale of space and corners: every card inset alike, registers in line with their card, corners of 12, 8 and 4, and one look for what is chosen | Accepted |
| [0094](0094-six-text-sizes-and-one-set-of-icons.md) | Six text sizes, Poppins throughout, icons at 16 and 20 in one line weight, and a magnifier on every box that finds things | Accepted |
| [0095](0095-roles-the-company-ticks.md) | What a role opens is ticked on a Roles page in Settings by the CEO and IT, who also make the company's own; the database follows the ticks; the CEO gives a role to a person | Accepted |
| [0096](0096-tarps-the-callers-turn-into-listings.md) | Property Leads, a screen for "for lease" and "for sale" tarps: their photos, the calls, whether List-It has the number, and the listing each became; each tarp a document every member reads and writes | Accepted |
| [0097](0097-property-leads-is-a-board.md) | Property Leads is a board: a column for each place a lead can stand, photo cards dragged between them, and a move that says how the call went; one column at a time on a phone | Accepted |
| [0098](0098-clients-billed-every-month.md) | Clients billed every month: set up once on a statement, each next month filled in from the last until the contract ends, and saved only when someone sends it | Accepted |
| [0100](0100-a-clients-contracts-and-documents.md) | A client's contracts and documents are kept in the Directory, open to the roles it opens for, beside what Billing Statements billed them | Accepted |
| [0101](0101-claude-drafts-the-text-to-an-owner.md) | Claude drafts the text to a property's owner from what its lead says, for a person to send; through Keystone's own small server, which keeps the key the CEO or IT pastes in Settings | Accepted |
| [0102](0102-claude-reads-the-photo-of-a-sign.md) | Claude reads the number, the offer and the property off a tarp's photo into the lead's form, for the caller to check before saving | Accepted |
| [0103](0103-an-account-is-an-employees-or-an-interns.md) | An account is an employee's or an intern's, set by the CEO and IT; excuse letters are addressed by it, and one already sent is kept on file with its original | Accepted |
| [0104](0104-the-connected-systems-ask-claude-through-keystone.md) | List-It, Post-It and the website ask Claude through Keystone's server, on its key, each up to a limit a month | Accepted |
| [0105](0105-claude-words-the-reason-in-a-letter.md) | Claude words the reason in an excuse letter from what its writer typed, for them to check; it is not told who or when | Superseded by 0109 |
| [0106](0106-each-department-has-its-signatories.md) | An excuse letter is signed by its department's signatory and HR, each in Keystone while it waits | Accepted |
| [0107](0107-signatories-sign-excuse-letters-by-hand.md) | An excuse letter's signatories sign the printed letter by hand, a department's on its interns' letters only; whoever is absent still chooses | Accepted |
| [0108](0108-an-account-has-its-departments.md) | An account has its departments, one or more, set by the CEO and IT from those Letter settings name; its excuse letters start in them | Accepted |
| [0109](0109-claude-drafts-an-excuse-letter.md) | Claude drafts an excuse letter from its reason, for its writer to change; it is not told who or when, and the letter may be written by hand | Accepted |
| [0110](0110-a-statements-proof-of-payment.md) | A billing statement keeps what was paid on it and the proof, which only the roles that open billing can open | Accepted |
| [0111](0111-the-kind-of-reason-follows-the-reason.md) | The kind of reason is guessed from what is typed, in English or Filipino, until someone picks one | Accepted |
| [0112](0112-an-attendance-admin-reads-the-attendance-records.md) | An attendance admin reads the interns' days, bathroom key log and payroll, for the attendance tracker's web version | Accepted |
| [0113](0113-the-website-moves-to-cloudflare.md) | The website moves from Vercel to Cloudflare, published by GitHub Actions after the checks | Accepted, the address not switched yet |
| [0114](0114-the-apg-map-is-list-its.md) | The APG map is List-It's, behind a Keystone sign-in, with a shortcut of its own on Home | Accepted |

Template:

```markdown
# NNNN. Title
Status: Proposed · Date: YYYY-MM-DD
## Context
## Decision
## Consequences
```
