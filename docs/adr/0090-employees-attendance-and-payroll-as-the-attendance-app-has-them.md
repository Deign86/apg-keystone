# 0090. Employees' attendance and payroll, as the attendance app has them

Status: Accepted · Date: 2026-12-26 · Extends [0008](0008-employee-timekeeping-and-payroll.md), [0011](0011-requests-for-funds.md) and [0059](0059-budget-proposals-a-screen-of-ones-own.md)

## Context

- **The ask** (2026-12-26): employees get what Alpha Premier Attendance gives interns, one to one, inside Keystone, with
  attendance and payroll as two modules. Two things differ: employees have one 15-minute grace a week, and each employee's
  pay is their own, set and changed by HR. The attendance app once had an employee payroll with a form for it; its
  fields are to be reused.
- **Keystone had both modules** (0008), shown as "Coming soon", with rules of its own: late by the minute, no ID card, no
  way to change one person's cut-off, and every pay setup readable by every member, with rates in the Activity log.

## Decision

- **The two modules are brought up to the attendance app,** not joined by two more. Interns stay in that app, which is
  unchanged and still shares nothing with Keystone.
- **Days count by the attendance app's rules** (its `docs/payroll-policy.md`, the version with the weekly grace): late and
  undertime cost each started hour, no minute is charged twice, and a day never timed out of is not paid until HR adds
  the time out. This replaces "by the minute" of 0008.
- **Time is taken by ID card,** on a reader that types the number, or **assisted**, with a reason and who did it. A past day
  added by hand says why. Any date can be opened, narrowed and exported.
- **Payroll gains the old employee form:** every amount of one person's cut-off can be typed over, and an adjustment added
  with its reason. It also gains a breakdown of what each day cost, closing for some employees, and a list of every cut-off.
- **Someone with no paid day in a cut-off is paid nothing and owes nothing,** as in the attendance app.
- **Pay is private.** Payroll has a grant (`payroll: true`): it opens for the CEO, and for whoever the CEO gives it to in User
  Accounts, whatever their role. So Accounting's interns no longer open it by their role. A grant that is not `personal`
  now opens its screen for the CEO, as `MemberGrant` already said.
- **Two collections of their own:** `keystone/{company}/pay/{id}`, read and written only by an owner and a member with `payroll`;
  and `keystone/{company}/dtr/{id}`, an employee's day, which every member reads and writes, as they did.
- **Both screens are released** (0017).

## Consequences

- **Good:** a member without Payroll is given no pay by Firestore, whatever a changed copy of Keystone asks for. Two computers can
  time people in at once.
- **Cost and limits:**
  - **The live `firestore.rules` must be published before this is merged.** The web app goes live on every merge, and Keystone does not
    open when one of its lists is refused. The new rules change nothing for the Keystone that is live, so they may go first.
  - A pay setup saved while this was in beta stays in `ext/payroll`, which every member reads, until Payroll is next saved.
  - A cut-off closed before this keeps the pay it was closed with. An open one is priced by the new rules.
  - Any member can record or correct a day, as before; the day and the Activity log say how, and an assisted day says by whom.
  - A card's number is not in the log, but is in `ext/timekeeping`, which every member reads.
  - Government shares still come from the 2026 tables. HR types 0 for an employee who has none.
- **Left with the kiosk:** the photo, the spoken greeting, the bathroom key log, the Google Sheets sync, and cut-offs on dates of
  one's own.
