# Property Leads

Every "for lease" or "for sale" tarp photographed on an ocular, and whether it became a listing: who called its number and
what came of it, and whether List-It has that number on a listing already (docs/adr/0096). It is made for the company's
callers. Each tarp is a lead on the screen; the code and the records, named before the screen was, say tarp.

## Owns
- `src/index.tsx`: the screen.
  - A board with a column for where each tarp stands (To call, Call back, In talks, Listed, Closed, No number; docs/adr/0097). Call
    back lists the soonest due first. A search finds a number however it is written.
  - **Import photos…**: pictures, and the sheet about them (a CSV), in one go. A photo with no line in the sheet is added on
    its own and waits for its number. A photo imported before is not added again.
  - **Check in List-It**: looks for each unchecked number in List-It's listings.
- `src/Board.tsx`: the board and its cards. A card dragged to another column, or moved from its menu, asks what happened (how the
  call went, the listing it became), so where a tarp stands still comes from its calls. A narrow window shows one column at a time.
- `src/Detail.tsx`: one tarp. Its photos, its numbers (a tap calls), its calls, and the listing it became.
- `src/OwnerTextPart.tsx`: the text to the owner (docs/adr/0101). **Draft a text** has Claude write it from what the lead says; a person reads it, changes
  it, and sends it from their own phone with **Copy text** or a tap on the number. Keystone sends nothing.
- `src/TarpForm.tsx`: adding and editing one. A photo added is read by Claude into the boxes still empty, for the caller to check against it before saving
  (docs/adr/0102); **Read the photo** asks again.
- `src/photos.ts`, `src/Picture.tsx`: a photo made small enough to keep (1600px on its long side), and showing one, whole or small on a card.
- `src/rules.ts`, tested in `test/rules.test.ts`:
  - `PL-2026-0001` and on; a deleted number is never given out again;
  - where a tarp stands is worked out from its calls and its listing, never typed;
  - a digit nobody could read is `?`, and such a number is neither called nor looked for;
  - an extension (`loc. 203`) or the rest of a run of lines (`to 37`) shows and is not dialled; a number abroad (`+965…`) is
    called and not looked for in List-It;
  - a wrong number is left out, and the tarp closes when none is left;
  - a call nobody answered comes back the next weekday, unless the caller picks another day;
  - only the last call can be taken back;
  - a text is drafted for a lead with a mobile number that is not settled, never from its phone numbers, and dropped when what the lead says
    changes;
  - deleting a lead removes its photos, but for one another lead shows too.

The sheet's columns: `photo` (the file's name), `taken`, `lat`, `lng`, `place`, `offer`, `numbers` (separated by `;`),
`contact`, `property`, `notes`, `unsure`, `group` (the same for photos of one tarp) and `link`. Only `photo` is needed.

## Contributes
- **Home:** a tile, with how many tarps to call.
- **Overview:** the finding (owners due a call back), and the "New lead" button.
- **Activity:** log tag `PL`. A line names the tarp and what was done, never the owner's number.
- **Cloud documents:** `documents` keeps each tarp in `keystone/apg/tarps/{no}`, which every member reads, writes and
  deletes. The last number given stays in `ext/tarps`.
- **Go to a screen (Ctrl+K):** each tarp, by its number, place, contact or phone number.
- **Draft keys:** `tarps.open`, the tarp open; `tarps.column`, the column a narrow window shows.

## Needs
- `platform.listing-owners`, to look for a number in List-It. Without it (nobody signs in) the screen says List-It is not
  checked, and the rest works.
- `platform.owner-texts`, to draft a text. Without it (nobody signs in) the lead says where texts are drafted, and the rest works.
- `platform.sign-reader`, to read a photo. Without it (nobody signs in) the form is filled in by hand.
- The platform's stored files, for the photos. Without them a tarp keeps the photo's name and everything else about it.

## Removing it
The screen, its tile, its waiting items, its button and its log filter disappear. The tarps stay in `state.json` under
`ext.tarps`, and in the cloud in `tarps/{no}`, until a build with this module opens them again.
