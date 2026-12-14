# 0071. APG Onboard and APG Certify join the desktop app, and an intern's link opens a page on Keystone's Firebase

Status: Accepted · Date: 2026-12-14 · Builds on [0070](0070-the-interns-systems-are-a-desktop-app-on-keystones-firebase.md)

## Context

- **Under 0070** APG Intern Systems held APG Daily Progress only. APG Onboard and APG Certify still ran on one office
  computer, with their records in SQLite files there, and their cards in the app said they would move in next.
- **The ask** (2026-12-14): put Onboard and Certify into the desktop app too. Asked how, the owner chose:
  - their records kept apart from Keystone's, as each system's own;
  - an intern's link opening a page on Keystone's Firebase, since the app has no server on the office network for a
    phone to reach;
  - starting empty, with nothing copied in from the office computer.
- **What they are:** about 9,000 lines of server code (Express, SQLite) behind the screens, with files beside the records
  (scanned papers, ID pictures, certificates, signatures). Medical certificates and clearances are sensitive personal
  information (RA 10173).

## Decision

- **Each system's server code runs inside the app's page,** unchanged, on stand-ins for SQLite (sql.js), Express and
  multer. This is the app's own business; Keystone sees only what it saves.
- **Each system's records are its SQLite file,** gzipped, kept as Daily Progress's are (0070):
  - `isys_onboard/head` and `isys_certify/head`: the version, who saved it and when, their uid, how many parts.
  - `isys_onboard/v{n}p{i}` and `isys_certify/v{n}p{i}`: one part of the file, as bytes (`data`), at most 1,000,000
    bytes each.
  - Any member reads and saves them; a head names its own member; nobody removes a head; someone who is not a member
    sees nothing.
- **Their files** go to Storage under `keystone/{company}/files/isys-onboard/` and `…/isys-certify/`, the rule every
  kept file already has: only members open or keep one.
- **An intern's link** opens the intern link page on the project's Firebase Hosting (`https://apg-keystone.web.app`,
  deployed from the app's repository). The page and the app meet in Keystone's Firebase:
  - `isys_links/{token}`: what the link shows, its expiry, and which of the intern's requests the app took in or
    refused. A member's app publishes it after each save. Anyone may `get` it while `expiresAt` is ahead; the random
    token (20 to 64 characters) is what opens it, as the link's address did on the office computer. Nobody but a member
    lists the links, and a token that names nothing answers as refused.
  - `isys_links/{token}/inbox/{id}`: a request the intern made. Anyone may add one while the link is open: one of
    Onboard's six submit routes, addressed to that token, at most 20,000 characters and ten files, stamped with the
    time it arrived. Only members read, claim and remove them.
  - Storage `keystone/{company}/intake/{token}/{name}`: a file sent with one. Anyone may write it once, while the link
    is open, as a PDF or a picture of at most 15 MB under the name the page gives it. Nobody but a member reads it.
  - A member's app runs each request through Onboard's own submit routes, then removes it and its files.
- **These rules sit outside `cloud-layout.json`,** as `isys_progress`'s do, because Keystone never writes these
  documents.

## Consequences

- **Good:**
  - All three systems work on any computer with the app, with no office computer to keep on.
  - An intern's link works from anywhere, not only on the office network.
  - What the intern may do is still decided by Onboard's own submit routes; the rules only let them hand a request in.
- **Cost and limits:**
  - **The first thing anyone outside the company reaches in Keystone's Firebase.** Holding a link reads that intern's
    details and checklist (never a stored file) until it expires, as on the office computer. The link page sends no
    referrer, is not indexed and cannot be framed. Writing is limited to the shapes above; a holder can still fill an
    inbox with requests the app then refuses, until the link expires or is turned off.
  - **The app takes requests in only while a computer has Onboard open.** Until then they wait, and the intern's page
    shows what they sent as sent.
  - Every save writes the whole SQLite file: a few hundred kilobytes for a year of interns, gzipped. Firestore's free
    plan allows 20,000 writes a day.
  - The rules must be published (`firebase deploy --only firestore:rules,storage`) and the link page deployed before the
    app saves or a link opens.
  - Checked by `e2e/cloud/intern-systems.e2e.ts` (the records) and `e2e/cloud/intern-links.e2e.ts` (the links, their
    inboxes and their files).
