# 0112. An attendance admin reads the attendance records

Status: Accepted · Date: 2027-01-02 · Extends [0028](0028-the-attendance-records-live-here.md) and [0030](0030-the-ceo-names-attendance-admins.md)

## Context

- Every system Keystone opens is getting a web version (2027-01-02). The attendance tracker's shows its records, from any
  browser, and changes nothing: the kiosk is their one writer (docs/adr/0028).
- The owner chose who sees it: the CEO and the attendance admins, the people who open those screens on the kiosk already.
- Until now the tick on a member was a field the kiosk read, not a rule. An attendance admin could not read `att_…` in
  Firestore.

## Decision

- **A member with `attendanceAdmin: true` reads three collections:** `att_attendance`, `att_bathroom_log` and
  `att_payroll_cutoffs`. They are what the web version shows.
- **Nothing else opens.** `att_users` and `att_audit_logs` hold what the page has no use for, and `attprivate_…` holds TINs
  and bank account numbers. Only the kiosk and an owner read those. Nobody but the kiosk writes any of them.
- **An owner needs no tick,** as before.

## Consequences

- Taking the tick away, or the account, closes the records in the web version at once. The kiosk still remembers a sign-in
  for seven days (docs/adr/0030).
- The tick now opens interns' pay from anywhere, not only at the kiosk. The CEO gives it in User Accounts.
- A row of `att_attendance` carries the number of the card that was tapped. The page does not show it, but whoever may read
  the row can.
- A screen the web version gains later may need its collection added here.
