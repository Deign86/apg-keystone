# Home

## Owns
The hub of APG's systems, in this order: the phoenix, the Orbitron greeting, the day and the clock on one line; what waits
on you; Keystone's screens; and the connected systems. Findings show on Overview and at the top of the screen each
belongs to, not on Home.

## Contributes
Nothing. It collects:
- the three most urgent records waiting on you, from every module (`waitingOf` in `@keystone/kit`), each opened by its
  own module, with a way to the rest: on Overview, or in place where Overview is not installed or still to come;
- tiles from every module with `onHome` and `stat`, handing each `stat` the installed modules (docs/adr/0021), each with
  its rail icon, in the rail's order and under the rail's sections (`railOf`, docs/adr/0075): Finance and People. Those in no
  section (Overview, the Activity Log) are small links above them, without a figure;
- a shortcut for every connected system, in one row where their names fit, with "Update to …" under it when a newer version of the app is out
  (`@keystone/kit` › `ConnectorShortcut`, docs/adr/0035). It shows nothing else of them: Keystone only opens these apps
  (docs/adr/0007).

## Needs
Nothing.

## Removing it
The rail starts at the next screen, which takes ⌘/Ctrl+0 (docs/adr/0075), and the connected systems' shortcuts are no
longer shown anywhere.
