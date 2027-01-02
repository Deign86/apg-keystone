# My Profile

What is a person's own: the name Keystone shows for them (docs/adr/0020), in the rail, as who prepared a voucher or
asked for funds, and in the activity log; their password (docs/adr/0016), signature and bank account. A page of
Settings, under You (docs/adr/0081), and in the menu under their name at the foot of the rail (docs/adr/0075).

## Owns
- `src/index.tsx`: the screen.
  - **Signed in to the cloud:** **Your name**, filled in with the name now shown, and **Save name**. The rail shows
    the new name at once, and a refusal stays on the form with its reason. The role is shown, not changed: only the
    owner changes roles. So is whether they are an employee or an intern, which the CEO and IT set (docs/adr/0103).
  - **Change password** (docs/adr/0016): Current password, New password and New password again. They stay signed in. (A
    forgotten password is reset from the sign-in screen, which is the app's.)
  - **Your bank account** (docs/adr/0052): bank, branch, account name and account number, with **Save bank account**
    and **Remove…**. Requests for Funds starts a transfer with it. Shown when the `accounts` service can keep it
    (`setBank`).
  - **Your signature** (docs/adr/0058): the signatures Company Details keeps, the one picked shown, with **Link
    signature** and **Unlink…**. What the member requests, prepares or approves is then signed with its name (core's
    `signerOf`). Shown when the `accounts` service can keep it (`setSignatory`).
  - **Records kept on this computer:** nobody signs in, so the screen says there is no profile to change.
- `src/rules.ts`: its rules, tested in `test/rules.test.ts`:
  - a new name is kept on one line with single spaces, needs at least one character and at most 80, and differs from
    the name now shown (`checkName`), and a refusal names the name field, which the form marks;
  - the log line names the old name and the new (`nameChanged`);
  - a bank account needs a bank, an account name and a number with a digit, each short text, and a refusal names its
    field (`checkBank`); the log says it was saved or removed, never the bank or the number (`bankChanged`);
  - a signature is linked only when Company Details keeps one under that name (`checkSignatory`), and the log says it
    was linked or unlinked (`signatoryChanged`).
  - a new password needs the current one, core's `MIN_PASSWORD` characters, the same twice, and to differ from the
    current one (`checkPasswordChange`); the log says who changed theirs, never the password (`passwordChanged`).
- The screen against a stand-in sign-in is tested in `test/screen.test.tsx`.

The name is not in the saved state. It lives with the sign-in, in the member document (`keystone/apg/members/{uid}`:
`name`, `bank` and `signatory`), which the platform offers to change as the `accounts` service's `rename`, `setBank`
and `setSignatory` when the build keeps its records in the cloud; the app's `platform/firestore.ts` writes it.
`firestore.rules` let a member change their own name, their own bank account and their own linked signature, and
nothing else of their member document. The kit then shows the member under the new name: it moves `ctx.who` when `rename` succeeds.

## Contributes
- **Activity:** log tag `PROF` (filter "Profile"): each name, password, bank account and signature link changed.

## Needs
The `accounts` service, which only the platform of a cloud build provides; without it, the screen says
there is no profile.

## Removing it
The page, its entry in the menu and its log filter disappear. Nobody changes their password in Keystone; Forgot
password? on the sign-in screen still works. Names are changed in the Firebase console again (docs/FIREBASE.md › Members),
or by the CEO making the account again.
