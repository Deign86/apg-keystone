# 0105. Claude words the reason in an excuse letter, for its writer to check

Status: Superseded by [0109](0109-claude-drafts-an-excuse-letter.md) · Date: 2027-01-02 · Extends [0084](0084-excuse-letters.md) and [0101](0101-claude-drafts-the-text-to-an-owner.md)

## Context

- **The ask** (2027-01-02): Excuse Letters uses Claude through the key Keystone already has.
- The rest of a letter is fixed wording. The reason is what people write themselves: in English, as a clause that finishes a sentence, 30 characters or more.
- A reason can be medical, and only the people on a letter, HR and the CEO read it.

## Decision

- **Word it with Claude,** under Reason, turns what the writer typed, in any language, into that clause. It goes into the box, where they read it, change it,
  or put their own words back. Nothing is sent by it.
- **Claude may only reword.** It is told to add no cause, illness, place, date or document that was not typed, and the form asks the writer to check that it is true.
- **It is sent the reason, its kind, and whether the letter is for a group or an employee.** Not the name, the days or the signature.
- **One more function, `draftLetterReason`,** in the server of 0101, with the same key and model, and the service `platform.letter-reasons`. Any member may ask. What
  was typed and what came back are not logged.

## Consequences

- **The function is deployed by hand** (docs/FIREBASE.md, step 7). Until it is, asking says Keystone's server did not answer, and the reason is typed as before.
- Anthropic receives the reason, which can say that someone is ill, without saying who. Something typed in it that names a person is sent as typed.
- Where nobody signs in, or without the service, the button does not show.
