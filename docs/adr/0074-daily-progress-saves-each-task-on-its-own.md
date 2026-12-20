# 0074. APG Intern Systems' Daily Progress saves each task on its own, so every computer shows the others' changes as they are made

Status: Accepted · Date: 2026-12-20 · Builds on [0070](0070-the-interns-systems-are-a-desktop-app-on-keystones-firebase.md)

## Context

- **Under 0070** APG Daily Progress, in the APG Intern Systems desktop app, saved its records as one JSON text:
  `isys_progress/head` and the parts of the text, saved whole a few seconds after each change and version-checked, so
  a save made from an older version is refused. Another computer saw a change only when it opened the records again.
- **The office now logs all intern progress there:** about 5,700 tasks once the old Google Doc was imported, with
  several people editing at once. Each change wrote the whole text again, and when two people saved at once, one of
  them was refused and told who had saved meanwhile.
- **The ask** (2026-12-20): every computer with the app shows the others' changes as they are made, and nobody's
  change is lost to someone else's. The app's side is built in its repository (branch `progress-live`) and was tested
  against the Firestore emulator with the rule below. What it needs from Keystone is that rule, since Keystone's
  `firestore.rules` govern the shared project.

## Decision

- **Each task is also saved as its own document,** `isys_progress_tasks/{task}`, a moment after it changes:
  - its fields (`year`, `month`, `day`, `date`, `assignedPerson`, `employeeNo`, `task`, `time`, `inquiriesCount`,
    `listingsCount`, `status`, `details`), all of them or only the ones that changed, merged into what is there; a
    count is added as a difference (Firestore's `increment`), so two computers' counts add up;
  - or `removed: true`, for a removed task;
  - stamped with `id` (the task's own id), `at`, the time the server took the save, and `by` and `uid`, the name and
    account of the member who saved it.
- **The rule:** any member reads them. A member creates or updates one only as themselves (`uid`), with only those
  fields, an `id` of 1 to 200 characters, a `by` of at most 200, `removed` only ever `true`, and `at` equal to
  `request.time`. Nobody deletes one, an owner included. Someone who is not a member, or not signed in, reads and writes
  none.
  - **`at` is the server's time,** never the computer's. Every computer orders saves by it, and no computer can
    backdate or postdate one, so "every task saved after a time" leaves none out, and where two computers changed the
    same field the later save stays on every computer alike.
  - **Nothing is deleted.** A computer listening for saves after a time would never hear of a deleted document; a
    removal is a save, so it hears of it like any other change.
  - Firestore checks the document as it will be after the save, so every save, even of one field, stamps `at`, `by`
    and `uid` again: a task names who saved it last.
- **The records as a whole stay** where 0070 put them, under the same rule: `isys_progress/head` and the parts of the
  text. Their text now also carries `liveMark`, the time (`at`) of the last task saved on its own that they already hold.
  - A computer opening the records reads them (the head and about ten parts), then listens only to the tasks saved
    after `liveMark`: a few hundred reads, not one for each of the 5,700 tasks. The listening is one query on one field
    (`at >`), which needs no index of its own.
  - **Folding.** A computer that opens with 300 or more tasks on top of the records saves the records whole again, with
    a new `liveMark`. The records are also saved whole when what is not a task changes (interns, school report edits,
    turnovers), version-checked as before.
- **Without this rule the app saves the records whole, as before.** It asks for the tasks first; refused, it keeps
  0070's way. So the app's release and publishing this rule can come in either order.
- **This rule sits outside `cloud-layout.json`,** as the other `isys_…` rules do, because Keystone never reads or writes
  these documents.

## Consequences

- **Good:**
  - A change shows on the other computers in about a second (1.7 s against the emulator).
  - Two people changing different tasks, or different fields of one task, both keep their changes; counts added on two
    computers at once add up. Nobody is refused for having saved from an older version.
  - A change writes one small document instead of the whole text.
- **Cost and limits:**
  - **Where two people change the same field of one task,** the later save stays, and nobody is asked.
  - **The collection only grows.** A removed task stays, as a `removed: true` document. Each is a few hundred bytes.
  - **Every save is read by every computer listening,** one read each, besides the reads of each open. Firestore's free
    plan allows 50,000 reads and 20,000 writes a day; the project is on the Blaze plan (0073).
  - **Any member may change any task,** as any member may save the records whole (0070). The rule checks the fields'
    names and the stamp, not each field's value; the app checks what it reads.
  - The rule must be published (`firebase deploy --only firestore:rules`) before the app saves tasks on their own. Until
    then it saves the records whole, as before.
  - Checked by `e2e/cloud/intern-systems.e2e.ts`: a member saves a task with the server's time and changes one field of
    it by merge; a save with the computer's time, another member's account, a field the app does not write or
    `removed: false` is refused; nobody deletes one; someone who is not a member, or not signed in, reads and writes
    none. The app's own tests are in its repository.
