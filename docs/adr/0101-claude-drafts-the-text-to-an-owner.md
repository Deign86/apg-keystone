# 0101. Claude drafts the text to a property's owner, through Keystone's own server

Status: Accepted · Date: 2027-01-01 · Extends [0096](0096-tarps-the-callers-turn-into-listings.md)

## Context

- **The ask** (2027-01-01): make texting the owners of Property Leads easier. Claude drafts a message for each owner from what the
  lead says, asking if they are open to brokers, so nobody has to look at the photo and work out what to write. Claude Sonnet 5.6. The only
  set-up left to do should be pasting the API key in Keystone.
- An API key spends the company's money. Keystone keeps no secrets, and anything in the app or in a record a member reads can be copied out.
- Until now Keystone had no server of its own, only Firestore and its rules.

## Decision

- **Keystone sends nothing.** A lead shows the draft, which a person reads, changes, and sends from their own phone: **Copy text**, or a tap on the
  number, which opens the phone's messages with the text in it.
- **A small server, `apps/server`:** Firebase functions in the project Keystone is already in. They know who is signed in, and a desktop
  Keystone may already reach their address. It is its own package, and no part knows it is there: Property Leads asks for
  `platform.owner-texts`, and the page for the key asks for `platform.claude-key`.
- **The key is pasted on Settings › Claude API Key,** by the CEO or IT, and kept where `firestore.rules` already open nothing to anyone. The functions read
  it. Keystone is told its last four characters. It is tried with Claude before it is kept.
- **Claude is told what the lead says and no phone number:** the offer, the property, the place, the contact's name, the notes and the calls so far. It
  may not say there is a buyer, or name a price.
- **A text is from "an admin of Alpha Premier Realty",** never a person by name (changed 2027-01-02; it named whoever asked, and the group of
  companies). Claude is no longer told who asks. The words are in `apps/server/src/owner-text.ts`, so changing them needs a deploy.
- **The draft is kept on its lead,** as last changed by whoever sent it. Changing what the lead says drops it, so that no text goes out with the old
  place in it. Nothing is drafted until somebody asks.
- **If Sonnet 5.6 declines to answer, Anthropic's own fallback model answers instead** (`fallbacks: 'default'`).
- **Deleting a lead keeps a photo that another lead shows too.** One photo is one file, so deleting either lead used to take it from both.

## Consequences

- **Good:** a text takes one tap and a read. The estimate is under one US cent each.
- **The functions are deployed by hand** (docs/FIREBASE.md), and no rules change. Merging first is safe: until they are deployed, drafting says
  Keystone's server did not answer, and everything else works.
- Anthropic receives the contact's name, the place and the notes of each lead a text is drafted for.
- Any member can have texts drafted, and each costs a little. The limit on spending is the one set in the Claude Console.
- A landline takes no texts, so a lead with nothing else says to call.
- A Keystone from before this drops a lead's draft if it edits that lead.
