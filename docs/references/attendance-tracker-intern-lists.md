# What the attendance tracker does for the interns' lists

For whoever changes the tracker (`Deign86/alpha-premier-attendance`). The decision is
[ADR 0083](../adr/0083-two-lists-connect-the-systems-an-intern-passes-through.md). The tracker already signs in here as a
device, reads the ID register every two minutes and sends its records, so both parts fit that pass
(`src-tauri/src/services/id_register.rs`, `cloud_mirror.rs`). Its users are already named by their ID number.

## 1. Send each intern's hours

After each pass that wrote to the INTERN DTR sheet, and every 15 minutes to catch HR's corrections:

1. For each active intern whose user ID is an ID number, find their tab as `dtr_sync.rs` does.
2. Read the tabs' `H1:J4` and day rows in one `values:batchGet`. The totals are found by their labels, not by cell: some tabs start a
   row lower.
3. Write `keystone/apg/internhours/{ID number}` when it differs from what was last sent:

   | Field | Type | What |
   |---|---|---|
   | `id` | text | The ID number, the same as the document's name |
   | `hours` | number, 0 to 5000 | COMPLETED HOURS as the sheet shows it, corrections included, past the required hours too |
   | `days` | number | The day rows' TOTAL HOURS added up |
   | `required` | number | TOTAL HOURS at the top, or 0 |
   | `upTo` | text | The last day with hours, `2026-12-22`, or empty |
   | `tab` | text | The tab's name |
   | `problem` | text | Empty, `no-tab`, `two-tabs` or `unreadable` |
   | `at` | text | When it was read, as an ISO time |

   With a problem, `hours` and `days` are 0. No other field is accepted, so no pay can be sent by mistake.
4. Write `keystone/apg/internhours/status` with only `at`, each time the sheet was read, changed or not.
5. Delete the document of an intern who is no longer active.

## 2. Turn a card off after the last day

On the same pass, read `keystone/apg/internended` (a count first, as for the register, is not enough: a day can change).

- **After** `endedOn` has passed in Manila, set that intern's user to inactive, once, and note that this is why.
- **Never sooner,** and never because of hours or anything else: interns stay on past their hours.
- When the document goes, or its day moves ahead, make active again only a user this turned off. One an administrator
  turned off stays off.
- Someone still timed in or holding a bathroom key is refused by the tracker's own rule; try again on the next pass.
- A tap on such a card says: "Internship finished. This card no longer records time. Please see HR if that isn't right."

Both parts ship together: Onboard takes hours arriving as the sign that last days are read too, and only then tells HR
that a card will stop.
