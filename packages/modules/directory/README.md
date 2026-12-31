# Directory

## Owns
The screen for the master list of vendors, clients and employees. The records and their rules are shared kernel
(`@keystone/core` › `kernel/directory.ts`), because every document reads them. You can add and edit records (in a dialog), remove them (one a document
uses after saying which records name it: they keep what was saved on them, and show the code where they name it only by
code), filter by type, and search. A refusal about the name (none, or one already used) marks the Name field.

**Clients first** (docs/adr/0100). It opens on the clients, with where each one's contract stands. A client opens in a dialog (`src/Client.tsx`):
- **Contracts:** what for, from when until when, notes and the signed copy. **Renew…** starts the next the day after, for as long again.
- **Documents:** a file each (PDF, Word or picture, 15 MB at most), with the day it is valid until, for one that expires.
- **Billing:** their latest statements, what they owe and until when they are billed every month, moved to the contract's end with a tap.
- **Billed, not in the Directory yet**, over the register: adds a client from their last statement.

`src/rules.ts` has their rules, tested in `test/rules.test.ts`. The files are the platform's stored files, under `directory/<code>/`;
removing a contract, a document or the client deletes them.

## Contributes
- **Overview and Home:** the clients whose contract ends within 30 days with nothing after it, as a finding and waiting items.
- **Go to a screen (Ctrl+K):** each client, by code, name, contact, phone or email.
- **Draft key:** `directory.open`, the client open.
- **Home:** a tile.
- **Activity:** log tag `DIR`.
- **Tags:** linked records show each connector's `tag` (RFID, WEB).

It collects two contributions from the other modules: `refersTo` (a record one of them names shows that module's tag
under "Used by", and removing it says so) and `selects` (the sentence after adding a record says where it can now be picked).

## Needs
- `billing.client-billing`, for what a client was billed. Without it, or for a role that does not open Billing Statements, none of that shows.
- The platform's stored files. Without them contracts are kept with no signed copy, and no documents.

## Removing it
Records can no longer be edited by hand. They still come in through connector imports, and vouchers, statements and
IDs keep reading them.
