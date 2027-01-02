# 0103. An account is an employee's or an intern's, and letters are addressed by it

Status: Accepted · Date: 2027-01-02 · Extends [0084](0084-excuse-letters.md) and [0092](0092-five-kinds-of-account.md)

## Context

- **The ask** (2027-01-02): each account says whether it is an employee's or an intern's, and only the CEO and IT set it. An employee's excuse letter is
  addressed to the CEO and the HR officer, an intern's to the HR officer alone, and nobody picks it on the letter. And a letter somebody already sent by
  email or on paper can be saved in Keystone without going to HR again.
- Letter settings held one addressee for everyone, and whoever wrote a letter said whether they were an intern.
- A role does not settle it: IT opens the same screens for its administrator and its interns.

## Decision

- **A member document has `worksAs`,** `employee` or `intern`. Until someone sets it, it follows the account: an intern's ID card says intern, and then the role
  does (`works` in `apps/keystone/src/roles.ts`; HR and Marketing are employees, the intern roles and IT are interns). Staff says nothing, and a CEO is always an employee.
- **The CEO and IT set it in User Accounts,** IT on their own account too. It is the one thing of a member IT changes: making accounts, roles and removing stay
  the CEO's. `firestore.rules` let IT write that one field, with one of those two words, and never on a CEO.
- **Letter settings name who employees' letters go to,** up to three people, and their greeting, beside who interns' go to. No name is in the code (0018).
  An employee's letter is not approved until they are set. One already approved prints as it did.
- **The form shows it, and does not ask.** Only where the account says nothing, or nobody signs in, does the writer choose. A group of employees and interns
  is refused, since their letters go to different people.
- **Save a sent letter** puts one on file: the days, the day it was sent, and the original (a PDF of up to 600 KB, or a photo) or the reason. It asks for no
  signature, has no limit of days past, and waits for nobody. It marks the calendar, and its days are taken.
- **The original is kept inside the letter's own document,** not in file storage, which every member reads: a reason can be medical, and the letter's rules
  already open it only to the people on it, HR and the CEO.
- **On file is kept as For Review with `onFile` beside it,** so the rules for letters did not change: they let a member keep their own letter under that status alone.

## Consequences

- **The live `firestore.rules` are published after the merge.** Until then the CEO can set it and IT is refused, with the sentence that says who may.
- **Someone in HR sets employees' addressees once** in Letter settings. Until then an employee's letter is sent and read, and not approved.
- A computer still on the version before this shows a letter on file as waiting for HR, without its original. It should not be answered there.
- An account's owner sees on My Profile which they are. A change reaches letters as soon as they open the screen again.
- HR sees a letter on file under All letters, with its original, so "on file" says nothing about whether it was excused.
