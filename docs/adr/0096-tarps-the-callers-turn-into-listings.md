# 0096. Tarps the callers turn into listings

Status: Accepted · Date: 2026-12-28 · Extends [0007](0007-connected-systems-are-shortcuts.md) and [0073](0073-list-its-server-in-keystones-firebase-project.md)

## Context

- **The ask** (2026-12-28): the company has many photos of "for lease" and "for sale" tarps from oculars. Its callers need to
  see which were called, whether the number is on a listing already, and which photos became listings.
- **A number on a listing is List-It's to know.** It reads owners' numbers from the listings' documents, and its server
  runs in Keystone's Firebase project with the same accounts (0073). Its function `findOwner` takes a number and answers with
  the listings' folders. Any role Keystone has may ask it.
- **Several people call at once,** so two saves must not undo each other.

## Decision

- **A new part, `@keystone/module-tarps`** (route `#tarps`, log tag `PL`), after Payroll, open to every role and released.
  People see it as **Property Leads**, and each tarp as a lead (`PL-2026-0001`), the name the owner chose; the code and the records say tarp.
- **Where a tarp stands is worked out, never typed:** To call, Call back, In talks, Listed, Already listed, Closed or No number,
  from its calls and its listing.
- **Each tarp is a document in `keystone/apg/tarps/{no}`,** which every member reads, writes and deletes, as the Directory's are.
  Its photos are made smaller and kept with the platform's stored files, under `files/tarps/`.
- **Keystone asks List-It one thing.** The platform of a build that signs in provides `platform.listing-owners`, which calls
  `findOwner` as the member signed in. This is an exception to 0007, which has Keystone read nothing from the apps it opens.
  List-It is not changed, and decides who may ask. The answer is folder ids, never a name or a number.
- **A match is a question for the caller, not an answer.** One owner may have several properties, so a tarp becomes "Already
  listed" only when someone opens the listing and says it is this property.
- **Photos come in with a sheet about them,** a CSV with a line for each photo, so a whole album is added at once. Importing the
  same photos again adds nothing.
- **The platform opens several files at once** (`Platform.openFiles`), and kit has the photo functions Requests for Funds had.
- **The activity log names the tarp and how the call went,** never the owner or their number.

## Consequences

- **Good:** a caller sees who to call today, and the company sees how many tarps became listings.
- **Cost and limits:**
  - **The live `firestore.rules` must be published before this is merged.** The web app goes live on every merge, and Keystone
    does not open when one of its lists is refused. The new rule changes nothing for the Keystone that is live, so it may go
    first.
  - Every member, interns too, sees the numbers on the tarps, which are put up in public, and what owners said on a call.
  - Roles the company made (0095) do not open Property Leads until it is ticked for them.
  - `findOwner` knows Philippine mobile numbers and Metro Manila landlines. It does not find a number on more than 30
    listings, nor one in a listing document that does not open by its link. So "no listing" means List-It knows of none.
  - What List-It said is kept with the day it was asked, and is asked again only when someone presses for it.
  - Where nobody signs in, List-It is not asked and the rest works.
  - If List-It renames or changes `findOwner`, the check says List-It could not be reached, and nothing is marked unlisted.
