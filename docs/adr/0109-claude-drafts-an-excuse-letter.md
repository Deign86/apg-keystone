# 0109. Claude drafts an excuse letter from its reason, for its writer to change

Status: Accepted · Date: 2027-01-02 · Extends [0084](0084-excuse-letters.md) and [0101](0101-claude-drafts-the-text-to-an-owner.md), replaces the button of [0105](0105-claude-words-the-reason-in-a-letter.md)

## Context

- **The ask** (2027-01-02): give only the reason, and Claude drafts the letter. Its writer can still edit it, or write it themselves.
- 0105 had Claude word the reason, one clause among the company's fixed words. Nobody could change the rest of a letter.
- A reason can be medical, and only the people on a letter, HR and the CEO read it.

## Decision

- **A letter may have words of its own,** an optional `body`: the paragraphs between the greeting and the closing. Without one it prints the company's words, as before.
  The date, number, addressees, greeting, closing and signatures stay Keystone's.
- **Draft the letter with Claude,** under Reason, fills it from what was typed, in any language. **Write it myself** starts from the company's words, with or without Claude. Either way
  the writer may change all of it, or go back to the company's words.
- **What the writer typed is never replaced without asking,** nor at all when they typed it while Claude wrote.
- **Claude is sent the reason, its kind, whether it is for a group or an employee, and whether it is a day, half or several.** Not who, and not when: it leaves `[days]`, and Keystone puts
  the days there. So they are always the form's, and change with it. Words that stopped saying them are pointed out, not refused.
- **Claude adds nothing to the reason.** It may say what the company's own letters do: an apology, and that pending tasks will be done or coordinated.
- **The reason stays, for HR's records.** In a letter with its own words it may be short.
- **One more function, `draftLetter`,** with the same key and model, and the service `platform.letter-drafts` in place of `platform.letter-reasons`. Any member may ask. Nothing of it is logged.

## Consequences

- **The function is deployed by hand** (docs/FIREBASE.md, step 7). Until it is, asking says Keystone's server did not answer, and the letter is written by hand.
- `draftLetterReason` stays deployed for a desktop Keystone that has not updated. Remove it once none is left.
- An older Keystone prints such a letter in the company's words, and saving a change there drops its own. They update themselves.
- `firestore.rules` do not change: the words are inside the record, which its readers already read.
