# 0114. The APG map is List-It's, behind a Keystone sign-in

Status: Accepted · Date: 2027-01-02 · Follows [0073](0073-list-its-server-in-keystones-firebase-project.md) and [0077](0077-list-it-is-a-connected-system.md)

## Context

- **The ask** (2027-01-02): the APG map needs a sign-in, and it should be Keystone's.
- The map's data came from a script outside Keystone that asked nobody to sign in.
- List-It has a map of the same listings. It signs in with a Keystone account, and its server refuses anyone without a role.

## Decision

- **The APG map is List-It's map.** No sign-in is added to the old script, and no second map is kept.
- **A connector, `apg-map`,** puts APG Map on Home beside List-It. It opens `https://listit.alphapremiergroup.com/#/map`, which
  asks for the Keystone account and then shows the map.
- **Every role that reaches List-It reaches the map:** interns have it in `INTERN_SYSTEMS`.

## Consequences

- **Good:** one map, with one set of accounts, and positions that fill in by themselves.
- **Cost:** it is a browser page, so a person signs in there once, even with Keystone open.
- A role whose systems were ticked on Settings › Roles shows it once APG Map is ticked there too.
- Checked by `packages/connectors/apg-map/test` and `e2e/connectors/apg-map.e2e.ts`.
