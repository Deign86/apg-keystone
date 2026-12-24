# 0079. Keystone has no ID screen of its own; the ID Maker desktop app makes, corrects and removes IDs

Status: Accepted · Date: 2026-12-24 · Finishes [0046](0046-the-id-maker-screen-is-not-installed.md) · The register is [0025](0025-the-id-register-is-kept-in-keystones-project.md)

## Context

- **The ask** (2026-12-24, Keystone's owner): Keystone is only a shortcut to the ID Maker, as it is to the other
  connected apps. Its own ID screen goes, and the shortcut opens the copy of the ID Maker under the owner's account, so
  that its releases update it.
- **What was left:** 0046 took the ID Maker screen out of the app but kept its package, `packages/modules/id-maker`,
  so it could be put back. It has not been, and an issued ID is corrected in the ID Maker, not in Keystone.
- **The shortcut was already right:** the `id-maker-app` connector finds, starts, installs and updates the ID Maker from
  `Deign86/apg-id-creator`'s releases (0029, 0035), a fork of `azure-cj/apg-id-creator`.

## Decision

- **The package `packages/modules/id-maker` is deleted,** with its rules, its tests and its card drawing. `id-maker`
  leaves the HR Intern role's screens (0072), where it opened nothing.
- **The `id-maker-app` connector stays as it is.** It is how anyone in Keystone gets to an ID.
- **Issued IDs are read, corrected and removed in the ID Maker,** which works on the register in Keystone's Firebase
  project. Keystone shows none of it.

## Consequences

- **Nothing changes on screen:** the screen was not installed.
- **What stays:** the `ids` key of the saved state, the `ids` collection and its rules, and the entries in the Activity
  Log (AGENTS.md rule 9). A backup made with the old screen's IDs still opens whole.
- **Putting the screen back** now means taking it from this repository's history, not adding a line.
- **The ID Maker's updates come from the fork.** A change made in `azure-cj/apg-id-creator` reaches people only once it
  is merged into `Deign86/apg-id-creator` and released there.
