# Budget Proposals

A staff member's own proposals for the CEO: what it is for, the plan, and the budget it needs, printed or saved as a
PDF, and its budget asked for through Requests for Funds. Asked for by Ma'am Jean, HR, as a module of her own. The CEO
gives it to her account in User Accounts, so the screen opens only for her (docs/adr/0059).

## Owns
- `src/index.tsx`: the screen, in two tabs.
  - **Proposals:** the member's own proposals, newest first: number, date, title and purpose, budget, needed by, and
    where its funds stand (Proposed, then the request's Pending, Approved, Paid, Declined or Withdrawn, with its RF
    number). A row opens the proposal; its menu edits or views it, asks for its funds, or deletes it. Saved drafts
    show above them.
  - **Proposal:** the form beside its paper: title, purpose, plan (optional), the budget lines, needed by (as soon as
    possible or a date), and prepared by. Save proposal, Save draft, Print, Export PDF, and **Ask for funds…**, which
    asks first, then files the request in Requests for Funds and keeps its number. While that request waits, is
    approved or is paid, the proposal can no longer change; declined or withdrawn, it can be changed and asked again.
- `src/ProposalPaper.tsx`: the Budget Proposal paper on the letterhead: the title, who prepared it, needed by, the
  purpose and plan, the budget with its total in figures and words, Prepared by (signed with the signature Company
  Details keeps for them) and Approved by lines, and where its request stands once asked.
- `src/rules.ts`: the records and their rules, tested in `test/rules.test.ts`:
  - `BP-2026-0001` and on; a deleted number is never given out again (`last`);
  - saving needs a title, a purpose, at least one budget line with its amount, a date when one is asked for, and who
    prepared it. A refusal names its field;
  - each member sees, changes, asks for and deletes only their own; with nobody signed in, whoever is there does;
  - asking for funds, the lock while a request is alive, and the sentence under the title;
  - `PROPOSER`, what the CEO gives a member so the screen opens for them.

## Contributes
- **Grant** (`grant`, docs/adr/0059): "Budget Proposals" in User Accounts, kept as `proposals: true` on a member. Only a
  member given it sees the screen, its tile and its button; it is never given to a CEO. With nobody signed in, it
  opens as any other screen.
- **Home:** a tile, with how many proposals the member has.
- **Overview:** the "New budget proposal" button.
- **Activity:** log tag `BP`. A line names the proposal's number and who saved it, never its title or budget, since
  every member reads the log.
- **Cloud documents:** `documents` keeps each proposal in `keystone/apg/bp/{no}`, with its author's `uid` beside it.
  `firestore.rules` let a member read and delete only their own, and write one only while the CEO gives them Budget
  Proposals; the CEO's account reads and writes any, so a backup holds them. The last number stays in `ext/proposals`.
- **Draft key:** `proposals.draft`. Saved drafts are private to their author (`private`, docs/adr/0041).

## Needs
- `funds.requests` from Requests for Funds, to ask for a budget and follow it. Without it a proposal is still written
  and printed, and the screen says its budget cannot be asked for from here.
- A sign-in, for the screen to be anyone's own. A build that keeps its records on the computer shows it to whoever is
  there.

## Removing it
The screen, its tile, its button, its log filter and the grant in User Accounts disappear. The proposals stay in
`state.json` under `ext.proposals`, and in the cloud in `bp/{no}`, until a build with this module opens them again. A
request for funds a proposal asked for stays in Requests for Funds.
