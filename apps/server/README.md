# Keystone's server

The few things Keystone cannot do in the app, because they need a secret the app must not hold. Today that is asking Claude to draft
a text (docs/adr/0101) or read a photo (docs/adr/0102). Firebase functions in Keystone's own project, in `asia-southeast1`, codebase `keystone`.

| Function | Who may call it | What it does |
|---|---|---|
| `draftOwnerText` | Any member | Writes the text to a property's owner from what the lead says |
| `readTarpPhoto` | Any member | Reads the numbers, the offer and the property off the photos of a sign |
| `draftLetter` | Any member | Drafts an excuse letter from its reason (docs/adr/0109) |
| `draftLetterReason` | Any member | Words only the reason, for a desktop Keystone from before 0109 |
| `claudeKeyStatus` | The CEO and IT | Says whether there is a key: its last four characters, who put it in and when |
| `saveClaudeKey` | The CEO and IT | Tries a key with Claude, and keeps it if it works |
| `removeClaudeKey` | The CEO and IT | Forgets it |
| `claudeForSystems` | The servers of List-It, Post-It and the website | Asks Claude for them on the company's key, up to a limit a month each (docs/adr/0104) |

## Owns
- `src/key.ts`: who is asking, and the key. It is in `keystone/apg/secrets/claude`, which `firestore.rules` open to nobody, so only these functions
  read it. It is never in an answer or a log.
- `src/owner-text.ts`: what is taken of a lead, and how Claude is told to write. **The wording of the texts is changed here.**
- `src/tarp-photo.ts`: what photos are taken, how Claude is told to read them, and what is taken of its answer (docs/adr/0102).
- `src/letter.ts`: what is taken of an excuse letter, and how Claude is told to write it (docs/adr/0109). `src/letter-reason.ts`: the same for only its reason.
- `src/relay.ts`: which connected systems may ask Claude through here, what they may ask, and each one's monthly limit (docs/adr/0104).
- `src/claude.ts`: asking Claude, and what each of its refusals means in a sentence for whoever asked.
- `src/index.ts`: the functions.
- `test/`: all of it against a stand-in for Claude. `e2e/cloud/claude.e2e.ts` runs the functions in the emulator, with Keystone in
  front of them.

It is no part of Keystone's packages: it imports none of them, and none imports it (`npm run check:boundaries`).

## Deploying it
It is not deployed by a merge. See docs/FIREBASE.md, step 7. List-It's functions are in the same project under their own codebase, `list-it`, and a
deploy of `functions:keystone` leaves them alone.

## Removing it
Delete the folder, its line in the root `package.json`, `functions` in `firebase.json`, and the functions in the Firebase console. Property
Leads keeps the texts it has, and says when one cannot be drafted or a photo cannot be read.
