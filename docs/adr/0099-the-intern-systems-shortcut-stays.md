# 0099. The Intern Systems shortcut stays on Home

Status: Accepted · Date: 2026-12-29 · Changes 0088

## Context

- Since 0088, a Keystone built with the interns' apps left out the shortcut to their desktop app, APG Intern Systems.
- People still use the desktop app. It has no updater of its own: Keystone's shortcut was the only thing that offered its
  newer version (0029, 0035), so those copies stopped being offered one.

## Decision

- **Every build shows the Intern Systems shortcut**, with "Update to …" when the installed copy is older. The three pages in
  the menu stay as they are. Both keep the same records.

## Consequences

- Home shows one more shortcut, and the interns' apps can be opened two ways.
- To retire the desktop app later, delete its connector (`packages/connectors/intern-systems/README.md` › Removing it).
