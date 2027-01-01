# 0102. Claude reads the photo of a sign, for a caller to check

Status: Accepted · Date: 2027-01-02 · Extends [0101](0101-claude-drafts-the-text-to-an-owner.md)

## Context

- **The ask** (2027-01-02): when a caller adds a tarp photo to a lead, Claude fills in the phone number, the property type, and whether it is for
  sale or lease, and the caller checks it. Only if it is not expensive.
- A wrong digit calls a stranger, so what Claude reads cannot go straight into the records.

## Decision

- **Adding a photo to a lead has it read,** into the boxes still empty. What a person typed is never replaced. **Read the photo** asks again, and reads the
  photos of a lead that came in by Import photos… with no number.
- **The caller saves, not Claude.** The form now shows the photos themselves, and a line says what was read and to check every digit. A digit Claude
  cannot see is `?`, and Keystone already neither calls nor looks up such a number.
- **One more function, `readTarpPhoto`,** in the server of 0101, with the same key, and the service `platform.sign-reader`. It takes four JPEGs at most, each as
  Keystone keeps it (1600 pixels), and answers in one fixed shape.
- **Claude Sonnet 5.6,** at medium effort. By the prices of 2027-01-02, a photo of 1200 × 1600 is about 2,500 tokens, and a reading about one US cent.
  Haiku 5.5 would be about a tenth of that; which reads digits better was not compared, and the saving is not worth a wrong number.

## Consequences

- **Good:** most of a new lead is filled in by the time the caller looks at it.
- **The function is deployed by hand** (docs/FIREBASE.md, step 7), and no rules change. Until it is, or when Claude cannot be reached, the form says the photo was
  not read and is filled in by hand as before.
- Anthropic receives the photo, with the numbers and names on the sign. 0101 sent it no phone number; drafting a text still sends none.
- Any member can have photos read. The limit on spending is the one set in the Claude Console.
- Import photos… does not read: hundreds at once would be saved with nobody checking them.
