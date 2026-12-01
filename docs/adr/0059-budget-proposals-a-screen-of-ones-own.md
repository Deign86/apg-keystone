# 0059. Budget Proposals, a screen of one's own

Status: Accepted · Date: 2026-12-01

## Context

- **The ask:** a proposals module for Ma'am Jean, HR, where she writes proposals and asks for funds. It is to be her
  own module, locked under her account. The details, and the name, were left to us.
- **What there was:**
  - every screen opened for every member;
  - what the CEO could give one member was a yes-or-no field on their member document, and only a connected system
    could contribute one (`Connector.memberGrant`, 0030, 0033);
  - requests for funds are read by every member (0051), so a proposal kept there would not be hers.
- **Nothing hardcoded (0018), and the repository is public:** her email or uid cannot be written into the code to
  lock the screen to her.

## Decision

- **A new part, `@keystone/module-proposals`**, titled **Budget Proposals** (route `#proposals`, log tag `BP`),
  right after Requests for Funds. "Proposals" alone did not say what they are for; these ask for money.
  - A proposal has a title, a purpose, an optional plan, budget lines, a date it is needed by (or as soon as possible)
    and who prepared it. It prints as a Budget Proposal paper on the letterhead, or saves as a PDF.
  - Released (0017): it was asked for for use.
- **A module may be given to members, as a connector's grant is (`ModuleDef.grant`, a `MemberGrant`).**
  - The registry gathers what the CEO may give into `Registry.grants`: the connectors' and the modules', each field
    once. A module whose field is taken or cannot be kept is left out with its reason. `memberGrants()` is gone.
  - The cloud platform reads the grants a member holds onto whoever signs in (`Member.grants`, moved from
    `MemberAccount`).
  - The kit shows each member the registry without the screens not given to them (`registryFor`, in
    `KeystoneProvider`), so the rail, Home, Overview, the routes and the services all follow from one place. With
    nobody signed in, every screen opens.
  - A grant can be a screen of the member's own (`MemberGrant.personal`): the CEO does not open it either, and User
    Accounts never offers it for an owner.
  - The CEO gives it in User Accounts, as "Make Budget Proposals…". Grants are read at sign-in, so the screen shows on
    the member's next start.
- **Her proposals are hers in the cloud too.** Each is a document in `keystone/apg/bp/{no}`, with its author's `uid`
  beside it (`RecordDocuments.readBy`, 0011).
  - `firestore.rules`: a member reads and deletes only their own, and creates or updates one, as themselves, only
    while their member document says `proposals: true`. An owner reads and writes any, as with private drafts (0041),
    so a backup holds them and restoring one puts them back.
  - The last number given out stays in `ext/proposals`, so two members never share a number.
  - The activity log, which every member reads, names a proposal's number and who saved it, never its title or budget.
  - Its saved drafts are private (0041).
- **Asking for funds goes through Requests for Funds, by a new service `funds.requests`** (`SERVICES.fundRequests`).
  - `file` makes a request For Approval from a purpose, the budget lines, a deadline and who asks. It is paid the way
    that person's next request starts in the form: to the bank account on Profile (0052), or as their last request
    was. It is refused as the form would refuse it.
  - `standing` says where a request stands, with the CEO's note.
  - The proposal keeps the request's number and shows its standing. While the request waits, is approved or is paid,
    the proposal cannot change; declined or withdrawn, it can be changed and asked again.
  - Without Requests for Funds a proposal is still written and printed, and the screen says its budget cannot be asked
    for from here.

## Consequences

- **Good:**
  - Ma'am Jean has a screen nobody else sees, and the CEO decides who has it without a build or a code change.
  - The next screen of someone's own is a `grant` on its `ModuleDef` and a rule in `firestore.rules`, with no change
    to the kernel.
  - A budget asked for here is decided exactly like any other request, on the screen the CEO already uses.
- **Cost and limits:**
  - The CEO's account can read her proposals in the cloud, and the CEO's Keystone downloads them, though it never
    shows the screen. This is what keeps them in a backup. Keeping them from the CEO too would leave them out of
    backups.
  - The request for funds a proposal files is read by every member (0051): its purpose names the proposal's title and
    number, and its expenses are the budget lines.
  - Hiding a screen is the kit's; keeping its records private is `firestore.rules`'. A module given to members whose
    records are in a shared list (`ext`) is hidden, not private.
  - A member given the screen sees it from their next sign-in or reload.
  - The live `firestore.rules` must be published after the merge. Until then, saving a proposal in the cloud is
    refused.
