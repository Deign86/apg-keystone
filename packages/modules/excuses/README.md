# Excuse Letters

A member tells HR about an absence, theirs or a group's, in the company's Notice of Absence. HR approves it, returns it
to be changed, or declines it, and it prints on the company's letterhead (docs/adr/0084). The letter's wording, its rules
and its letterhead come from the Excuse Letter System (`luanglorenz234/Excuse-Letter-System`), whose work this does.

## Owns
- `src/index.tsx`: the screen.
  - **To review** (`src/Review.tsx`), for whoever answers letters: the letters waiting, the soonest absence first, beside
    the letter as sent. For the one picked: the reason, the days, the people's earlier letters, who else is out, how it is
    signed, Print and Export PDF, and the answer. Returning and declining need a note.
  - **My letters**, or **All letters** for whoever answers them: number, reason or who, days and status. A row opens the
    letter; its menu withdraws it, or deletes it (the CEO). Saved drafts show above.
  - **Calendar** (`src/Calendar.tsx`): a month with who is absent on each day, by the letters waiting, approved or on file, and each
    opens its letter: one to answer under To review, any other in Letter entry. HR and the CEO see everyone's; anyone else,
    the letters they are on. Where a month's grid has no room, it lists the days someone is absent.
  - **Letter entry:** the form beside its letter. For one person or a group of up to six (`src/Others.tsx`), each signing
    on the device passed around.
  - **Intern or employee** comes from the account (docs/adr/0103), and decides who the letter is addressed to. The writer picks it
    only where the account does not say, or nobody signs in.
  - **Draft the letter with Claude** and **Write it myself** (`src/LetterWords.tsx`, docs/adr/0109): the letter's own words, from the reason typed in any
    language or from the company's words. Always the writer's to change, and never replaced without asking. Without them the letter prints the company's.
  - **Kind of reason** follows what is typed, in English or Filipino, until someone picks one (`src/reason-kind.ts`, docs/adr/0110).
  - **Save a sent letter** (`src/Original.tsx`, docs/adr/0103): one sent by email or on paper, kept with its original and never sent to
    HR. It is On file.
  - **Letter settings…** (`src/OfficeForm.tsx`): who interns' letters are addressed to and who employees' are, each with a greeting,
    who notes them, and the departments with who else signs each one's interns' letters (docs/adr/0106).
- `src/LetterPaper.tsx` and `src/letterhead.jpg`: the letter, one A4 page to its edges, which shrinks to fit.
- `src/rules.ts`, tested in `test/rules.test.ts`:
  - `EL-2026-0001` and on; a deleted number is never given out again (`last`);
  - whole days, half a day, or several days counted by their weekdays, 60 at most; sent at most 7 days after;
  - a reason of 30 to 400 characters, or in a letter with its own words, any reason and 40 to 1,200 characters of letter, and everyone named and signed, or all signing the printed copy;
  - nobody is on two letters for the same half day while one waits or is approved. A member's Keystone holds only their
    own letters, so one it cannot see is caught when HR approves;
  - a letter is changed and withdrawn by whoever filed it, until it is approved or declined;
  - who answers: the CEO, whoever the CEO made an approver, and HR's interns by their role, never on a letter they are on;
  - a letter signed by hand is approved once HR marks the paper copy received;
  - a letter prints and saves as a PDF from the moment it is sent until it is declined or withdrawn; those
    under "Noted by" sign the printed letter by hand (docs/adr/0107);
  - an approved letter keeps who it was addressed to and noted by;
  - an intern's letter is noted by their department's signatory and those who note interns' letters, an employee's only by those who note employees', and never by someone on it;
  - an employee's letter is approved only once Letter settings name who employees' go to, and a group is all employees or all interns;
  - a letter on file needs the day it was sent, and its original (600 KB at most) or the reason; it is kept as For Review with `onFile`.

## Contributes
- **Service** `SERVICES.departments` (docs/adr/0108): the departments Letter settings name, for User Accounts to say who is in which. A new letter
  starts in its writer's.
- **Member grant** (`memberGrant`, docs/adr/0084): "Excuse letters approver" in User Accounts, kept as
  `excuseApprover: true` on a member. The HR Intern role comes with it (`gives` in `apps/keystone/src/roles.ts`). The screen opens for everyone either way.
- **Home:** a tile, with how many letters wait for HR: everyone's for whoever answers them, one's own for anyone else.
- **Overview:** the letters waiting for whoever answers them, and those returned to whoever filed them; the finding; the
  "New excuse letter" button.
- **Activity:** log tag `EL`. A line names the letter's number and who acted, never who is absent, when or why, since
  every member reads the log.
- **Cloud documents:** `documents` keeps each letter in `keystone/apg/el/{no}`, with its status, who filed it (`uid`), the
  accounts of the people on it (`uids`) and HR's answer beside it. `firestore.rules` let it be read by the people on it, an
  approver and the CEO. The settings and the last number stay in `ext/excuses`, which every member reads.
- **Draft key:** `excuses.draft`. Saved drafts are private to their author (`private`, docs/adr/0041).

## Needs
- `platform.accounts`, to tell which people on a letter have an account, by the name on it, so they see the letter,
  and whether whoever it is from is an employee or an intern.
  A group's letter is not sent until they are read.
  Without it (nobody signs in) letters are written and printed, and none is answered.
- `platform.letter-drafts`, for Claude to draft the letter; without it, its button does not show and the letter is written by hand.
- A signature Company Details keeps, for whoever signs with theirs; without one they draw it or sign the printed copy.

## Removing it
The screen, its tile, its waiting items, its button, its log filter and the grant in User Accounts disappear. The letters
stay in `state.json` under `ext.excuses`, and in the cloud in `el/{no}`, until a build with this module opens them again.
