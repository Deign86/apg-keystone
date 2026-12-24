# 0084. Excuse letters, read only by those they concern

Status: Accepted · Date: 2026-12-25 · Extends [0011](0011-requests-for-funds.md), [0043](0043-export-pdf-is-the-print-with-its-text.md) and [0059](0059-budget-proposals-a-screen-of-ones-own.md)

## Context

- **The ask** (2026-12-25): bring the Excuse Letter System (`luanglorenz234/Excuse-Letter-System`) into Keystone as a
  small module of its own, not as a connected system. Anyone with an account files one. One letter may be for several
  people absent the same days for the same reason. The screens were approved as a mock-up first.
- **A reason can be medical.** Every member reads most of Keystone's records, so a letter needs a list of its own.
- **HR answers, and HR is staff.** The one permission a module could give (`ModuleDef.grant`, 0059) opens a whole
  screen to those given it. Here everyone opens the screen, and a few do more on it.

## Decision

- **A new part, `@keystone/module-excuses`** (route `#excuses`, log tag `EL`), after the Directory, open to every role.
  It carries over the original's wording, letterhead and rules. The names it had written in are settings (0018).
- **A module may give members more to do on its screen: `ModuleDef.memberGrant`,** as a connector does (0030). The registry
  gathers it into `Registry.grants` with the same checks, and it hides nothing. The CEO makes an approver in User Accounts
  (`excuseApprover` on the member).
- **HR's interns answer letters by their role,** since it is part of their work. A role may come with what the CEO otherwise gives
  one by one (`gives` on `MemberRole`, 0072): `hr-intern` comes with `excuseApprover`, and User Accounts says so where the
  role is picked. `firestore.rules` name the role too, and a test keeps the two the same.
- **Each letter is a document in `keystone/apg/el/{no}`,** with `status`, `uid` (who filed it), `uids` (the accounts of
  the people on it) and `decision` beside its body. `firestore.rules`:
  - **read** by the people on it who have an account, an approver, and an owner;
  - **filed, changed and withdrawn** by its filer, as themselves, while it waits or was returned, and never answered so;
  - **answered** by an approver not on it, as themselves, changing neither who filed it nor who reads it;
  - **deleted** by an owner.
- **The record layout learns two things** (`RecordDocuments`): `readBy` may hold a list of members (`readByMany`), and
  `readAllWith` names the grant whose holder reads every record. The platform asks Firestore for just that.
- **The activity log says who acted on which letter, and nothing of it.**
- **A letter fills the page.** Kit gains `FullPage`: one A4 on a letterhead that is a picture of the whole page, printed to its
  edges. The PDF drawn by Keystone (0043) keeps a JPEG picture as one, names Times, which every PDF reader has, instead of
  leaving out its text, and places a justified line's spaces where the browser did.
- **The box to sign in is kit's** (`SignaturePad`): Company Details had it, and now a letter does too.

## Consequences

- **Good:** nobody but HR, the CEO and the people on a letter reads its reason, whatever a changed copy of Keystone asks for.
  The next screen where a few may do more takes a `memberGrant`.
- **Cost and limits:**
  - **The live `firestore.rules` must be published before this is merged.** The web app goes live on every merge, and Keystone
    does not open when one of its lists is refused. The new rules change nothing for the Keystone that is live, so they
    may go first.
  - A member's Keystone cannot see others' letters, so it cannot refuse a second letter for a day it does not know of. HR's
    can, and refuses to approve it.
  - The accounts on a group's letter are found by name when it is sent. A misspelled name, or one two accounts share, is
    printed on the letter, but that person does not see it on their account.
  - The rules cannot read the letter's text: a filer could name anyone. Each signature is on the letter for HR to see.
  - Who letters go to is in `ext/excuses`, which `firestore.rules` let any member write, as they do every module's settings.
    Only the screen keeps it to HR and the CEO.
  - An approver not named under "Noted by", as an HR intern is not, approves without a signature on the letter. HR signs
    the printed copy, or is named there and approves it.
  - The original's comments on highlighted words were left out; an answer has a note.
- **Not released:** it says "Coming soon" outside a beta build (0017) until its author agrees to the reuse, since the original
  has no licence, and it is settled whether numbers go on from the original's.
