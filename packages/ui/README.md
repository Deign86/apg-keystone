# @keystone/ui

Keystone's design system as React components: APG's gold, black and fonts, in a look of Keystone's own (docs/adr/0080).

- `src/theme.css`: **generated** from `shared/design/tokens.json` by `npm run sync` (Tailwind `@theme` plus Orbitron,
  Poppins, and two small fonts made from Poppins: Keystone Peso, the peso sign it lacks, from
  `scripts/build-peso-font.py`, and Keystone Figures, its digits on one width so amounts line up, from
  `scripts/build-figures-font.py`). Never edit it by hand.
- `src/styles.css`: base styles, `.plane` (a surface: one tone up, lit along its top edge, no outline), `.tabular-nums`
  in Keystone Figures everywhere but on the papers, the eyebrow and input chrome, the print stylesheet, the fixed z-index
  scale, and the touch sizes: under `data-touch` every control is 44px each way, a text field's text 16px, and a box to
  tick takes a tap across 44px (docs/adr/0047).
- `src/touch.ts`: `watchTouch` marks the page `data-touch` while its main pointer is coarse (a phone, a tablet). Tested
  in `test/touch.test.ts`.
- `src/look.ts`: how it all looks and works on this device (docs/adr/0085): theme, sizes, contrast, motion, rows a page, how long a
  message stays. `watchLook` draws the page in it, `useLook` and `changeLook` read and change it. `src/kept.ts` keeps one text on
  the device, never in the records. Tested in `test/look.test.tsx`, with the contrast of every theme.
- `src/choice.tsx`: `Choice` (a few choices on one bar, one picked, or each under a picture; radio buttons to the keyboard).
- Spaces and corners: `p-card` (every card's inset) and `rounded-card`, `-control`, `-inner` (docs/adr/0093); `npm run check:spacing` refuses others.
- `src/primitives.tsx`: `Button`, `Panel`, `ScreenHeader`, `SettingRow`, `Eyebrow`, `SectionLabel`, `KeyBadge`, `StatusPill`, `Tag`,
  `EmptyState`, `KeystoneMark` (the logo's keystone, only for the selected screen in the rail and empty screens),
  `FigureStrip`, `initialsOf`, `cn`.
- `src/fields.tsx`: `Field`, `TextInput`, `CellInput`, `TextArea`, `SelectInput`, `Checkbox`, `FieldRow`, all built
  on Base UI's `Field` so every control is labelled. `FieldMarks` marks the fields a refusal names (`Refusal`: the
  sentence and the `name`s of its fields): each turns red, is announced invalid and tied to the sentence until it is
  edited, and the first takes the focus and scrolls into view (docs/adr/0044).
- `src/register.tsx`: `Register` (a real table with keyboard-openable rows; a column marked `detail`, a breakdown it
  can do without, is left out while the table is too narrow to show every column whole; `current` marks the row open
  in the form beside it, `aria-current` and a tint; `paged` shows a long
  register a page at a time, as many rows as chosen on this device, with Previous and Next, on the page of the current row; `group` folds two or more rows of
  one kind, such as vouchers to one payee, into a row that opens to show them, a page then counting folds; on a
  phone each row stacks, and the boxes to tick stay hidden until Select is pressed) and `RowMenu`. Tested in
  `test/register.test.tsx`.
- `src/menu.tsx`: `MenuButton` (a button that opens a menu of actions, as Overview's New) and the list it shares with
  `RowMenu`.
- `src/tip.tsx`: `Tip` (a few words on what the pointer or the keyboard is on, in place of the browser's `title`, which lint refuses;
  `says` is `more`, `name` or `cut`: a name in full, shown only while it is cut short; `keys` sets a shortcut apart) and
  `TipProvider`, the one tooltip they all open (docs/adr/0089). Tested in `test/tip.test.tsx`.
- `src/tabs.tsx`: `Tabs` (one screen split into views shown one at a time, on Base UI's `Tabs`: a row of tabs in a
  recess, the shown one raised in gold, an optional muted note after each name; every panel stays
  mounted while hidden, so a register's page or a half-filled form is as it was on coming back; a change of tab made
  while the page is scrolled past them brings the tabs back into view; narrower than its tabs, the row scrolls sideways).
- `src/overlays.tsx`: `FeedbackProvider`, `useNotify` (toasts, at the bottom of the window, or at the top while the
  bottom would cover the control a person is using or its form: `toastEdge`, docs/adr/0076, tested in
  `test/toasts.test.tsx`), `useConfirm` (an alert dialog for anything destructive), `AlertSheet` (an alert dialog its
  owner opens and closes, with its own buttons), `Sheet` (dialog).

## Rules

- It knows nothing of Keystone's rules: it depends on no Keystone package (checked by `npm run check:boundaries`).
  Any APG app could use it.
- It follows ui-skills' `baseline-ui`, `fixing-accessibility` and `fixing-motion-performance`, and Taste Skill's app
  rules (see `docs/DESIGN.md`). Base UI is the only primitive layer; don't mix in another.
- A component two Keystone modules need, but which is Keystone-specific, belongs in `@keystone/kit`,
  not here.
