# 0083. Two short lists connect the systems an intern passes through

Status: Accepted · Date: 2026-12-25 · Builds on [0025](0025-one-register-of-issued-employee-ids.md), [0028](0028-the-attendance-records-live-here.md) and [0071](0071-onboard-and-certify-in-the-desktop-app-and-interns-links.md) · Keystone reads from other systems' lists for the first time since [0007](0007-connectors-are-app-shortcuts.md)

## Context

- **The ask** (2026-12-25): make the connected systems work as one, without anyone typing the same thing twice.
- **Most of it was there.** The ID Maker's register (0025) already gives a new intern to the attendance tracker, and to
  APG Onboard's Add intern. Two steps were by hand:
  - **Hours.** The tracker fills in the INTERN DTR sheet and HR corrects it. Onboard got the hours only when someone
    downloaded the sheet and imported it.
  - **The end.** HR closed an internship in Onboard, the tracker and Keystone, one after another.
- **The required hours are a minimum.** Interns stay on past them: until their semester ends, or for co-interns who are
  not done yet. So reaching the hours, or being given the Certificate of Completion, does not end anything.

## Decision

- **Two collections, each written by one system, named by the ID number:**

  | Collection | Written by | Holds | Read by |
  |---|---|---|---|
  | `internhours/{no}` | the attendance tracker, as a device | the tab's COMPLETED HOURS, its days added up, the required hours, the last day with hours, the tab's name, a problem if there is one | members (Onboard) |
  | `internhours/status` | the same | when it last read the sheet | members (Onboard) |
  | `internended/{no}` | APG Onboard, as the member signed in | the last day, and who set it | the tracker, and Keystone |

- **The sheet is the official record of hours,** since HR corrects it. Its total is used even when it is lower than
  Onboard's, and past the required hours. Hours HR types into Onboard stay as typed until HR lets them follow it again.
- **Only a last day HR sets ends an internship elsewhere.** It may be ahead. After it, the tracker turns the intern's
  card off. Being Completed is separate, and why someone left is never shared.
- **An account can say which intern it is for** (`internId` on the member), picked by the CEO from the ID cards when
  making it or from its row on User Accounts. Once that intern's last day has come, User Accounts reminds the CEO.
  **Keystone never removes an account by itself.**
- **This is the accounts screen's alone.** Home still only opens the connected apps and shows nothing of theirs.

## Consequences

- **Good:** nobody downloads the sheet; an intern's hours match by number, not by a name spelled two ways; one last day
  closes the rest.
- **Order of release:** these rules first, then the tracker, then APG Intern Systems. Each is harmless without the next:
  Onboard says nothing of the sheet until the tracker shares hours, and a last day nobody reads changes nothing.
- **Cost and limits:**
  - The tracker's computer has to be on. Onboard keeps the last hours it got and says how old they are.
  - An account made before this has no ID card until the CEO picks one, so nobody is reminded of it.
  - Any member can write a last day, as any member can keep every record in Onboard (0071).
- Checked by `e2e/cloud/interns.e2e.ts`; what the tracker has to do is in `docs/references/attendance-tracker-intern-lists.md`.
