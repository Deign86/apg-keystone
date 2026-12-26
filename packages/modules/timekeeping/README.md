# Timekeeping

Employee time-ins and time-outs, kept in Keystone and reachable only from Keystone's own screens. It does for
**employees** what the attendance tracker (`Deign86/alpha-premier-attendance`) does for interns, by the same rules
(docs/adr/0090); the interns stay in that app, which is unchanged.

| | Attendance tracker (separate app) | Timekeeping (this module) |
|---|---|---|
| Who | Interns | Employees in the Directory |
| How time is taken | An ID card tapped at the kiosk, or assisted with a reason | The same: an ID card on a reader that types its number, or assisted with a reason |
| Late and undertime | Each started hour, after one 15-minute grace a week | The same |
| Pay | One intern rate | Each employee's own, in the Payroll module |
| Photo, spoken greeting, bathroom key log, Google Sheets sync | Yes | No: they belong to the kiosk at the door |
| Export | Google Sheets | A CSV file of the day shown |

## Owns
- `src/rules.ts`: the office day (8:00 AM to 5:00 PM, Monday to Friday, 12:00 to 1:00 PM unpaid), the weekly grace,
  time in and out by card or assisted, ID cards, corrections, holidays, the tally payroll prices, the CSV, and what it
  contributes. A refusal names the field it is about, which the form marks. Tested in `test/rules.test.ts`.
- `src/index.tsx`: the screen. **ID card** is where employees tap. **Today** (or any earlier date) lists every
  employee, narrowed to who is in, out, late, assisted or missing, or by name, with Time in, Time out, their card, and
  the day's correction. **Daily time record** shows one employee's cut-off day by day; opening a past day corrects it.
  **Holidays** lists the days the office observes, regular or special.
- Its data: `state.ext.timekeeping` = `{ records: [{ id, emp, date, in, out, ot, note, via?, by?, why? }], holidays:
  [{ date, name, kind }], cards: [{ emp, card }] }`. In the cloud each record is its own document, `dtr/{id}`, so two
  computers timing people in never save over each other. Days saved before that are under `days`; the next save moves them.

### How a day counts
- **On time:** in by 8:00 AM.
- **Weekly grace:** the first arrival of the week (Monday to Sunday) that is 1 to 15 minutes late counts as on time.
  It is used once; a later one that week is late. An arrival more than 15 minutes late does not use it.
- **Late:** each started hour after 8:00 AM (8:01 is one hour, 9:01 two).
- **Undertime:** each started hour not worked before 5:00 PM, counted from when the late hours end, so no minute is
  charged twice and a day never costs more than itself.
- **Half day:** in at or after 12:00 PM, or out at or before 1:00 PM. The hours missed are charged as a half day.
- **No time-out:** a past day never timed out of is not paid until the time out is added. Payroll says whose it is.
- **Absent:** a past weekday with no time-in that is not a holiday. Today is "Not in yet" until it is over.
- **Overtime:** only the approved hours entered on a correction, never worked out from a late time-out.
- **Holidays:** a regular holiday not worked is paid; working a special day adds 30% of the daily rate, a regular one
  100% (priced in Payroll).

A day added by hand says why, and an assisted time says why and by whom. A card's number is never in the Activity log.

## Contributes
- **Home:** a tile with "In today, N of M".
- **Overview:** the "Employees in today" figure.
- **Finding:** a past day with no time-out (priority 8), so it is corrected before payroll.
- **Activity:** log tag `DTR`.
- **Directory:** an employee with a recorded day is kept (`refersTo`), marked `DTR`.

## Provides
`timekeeping.employee-attendance` (`SERVICES.employeeAttendance`, typed `EmployeeAttendance` in core): an employee's
`AttendanceTally` for a period (scheduled days, days worked, half days, absences, holidays, the minutes charged as late,
undertime and half days, overtime hours, and a note for each day that costs something). Payroll prices it.

## Needs
Employees in the directory (data).

## Removing it
The above disappear, and so does the attendance service: Payroll then pays every weekday of a cut-off in full and
says so. Saved days and holidays stay in `state.json`.
