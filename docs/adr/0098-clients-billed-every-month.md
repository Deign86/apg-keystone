# 0098. Clients billed every month

Status: Accepted · Date: 2026-12-29 · Extends [0053](0053-repeated-details-fill-themselves.md)

## Context

- Virtual office and other clients are billed the same thing every month, like a subscription. The owner wants to set a
  client up once and have the months after filled in for as long as the contract runs.
- Until now the next month was the last statement opened, its month, dates and number changed by hand, and saved as new.
- Every member reads the cloud's `ext` documents. A list of clients and what they pay kept there would reach people whose
  role opens no billing (0092). And two computers that open on the 1st must not both write the month.

## Decision

- **A statement says it is one of a client's months** (`Statement.repeat`): which client's, which billing day, and when the contract ends. There is no list of clients beside the statements, so what a role may read is
  as it was, and `firestore.rules` does not change.
- **The next month is worked out, not saved.** Once its date comes it is **Ready**: on Billing Statements, Overview and Home, filled in
  from the latest statement that is not void. It enters the register, takes its number and counts as money owed only when
  someone checks it and saves it as sent. So nothing is written by opening Keystone, and no client owes on a
  statement nobody sent.
- **Dated the 27th, due the 1st after it.** The owner's rule for every client, so it is written once in billing (`monthly.ts`) and not kept per
  client. A statement dated another day stands for the 27th nearest it, and the next goes back to the 27th. Ticking Bill
  every month on a new statement puts it on those days, unless its date was changed by hand.
- **The contract's end is compared with the due date:** one due January 1 is not filled in for a contract that ends December 31.
- **One month at a time, in order.** A month missed is offered before the one after it. A month billed some other way is
  skipped. A second save of the same month is refused.
- **Months named in the charges and Notes move on** ("December 2026" → "January 2027", "Dec 1-31" → "Jan 1-31"). A line that
  names a month further than one from the statement's own (a contract's date) is left alone.
- It starts from the form (**Bill every month**) or from any saved statement's menu, even a paid one. **Monthly clients** lists them, and
  changes the contract end, skips a month or stops.

## Consequences

- **Good:** a price changed on one month carries to the next, since each is filled in from the last.
- **Cost:** someone still opens, checks and sends each month: Keystone emails nothing. A month written in figures (12/01/2026)
  is not moved, and a last month that is only part of one is not prorated.
- A Keystone from before this keeps `repeat` on statements it does not edit, and drops it from one it does.
