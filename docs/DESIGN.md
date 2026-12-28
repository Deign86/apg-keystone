# Keystone design

Keystone has a look of its own (docs/adr/0080): a precise, official ledger. Amounts line up, document numbers are gold,
and the paper being written is the brightest thing on screen. Read this before changing how any screen looks. The values
live in `shared/design/tokens.json`. `npm run sync` turns them into the Tailwind theme (`packages/ui/src/theme.css`), and
CI fails if the two drift apart.

## Where the look comes from

| Source | What Keystone takes from it |
|---|---|
| **The Alpha Premier logo** | Black and gold, Orbitron, the phoenix, and the keystone shape. |
| **APG Post-It** (`azure-cj/apr-post-it`) | The principle only: depth from layered surfaces instead of outlines, and text that is easy to read. None of its layouts or fonts. |
| **Attendance tracker** (`alpha-premier-attendance`) | The ground `#0b0a08`, the ink `#f6f2e9` and the golds. Home's greeting and clock. |
| **Taste Skill** (`.agents/skills/design-taste-frontend`, app-screen rules) | • Colour goes only on data and the one primary action.<br>• Figures are right-aligned with tabular digits; a missing value is a grey dash (`DASH` in `@keystone/core`).<br>• Every title has one finding sentence under it, saying what needs attention, written by a rule. |
| **ui-skills** (`baseline-ui`, `fixing-accessibility`, `fixing-motion-performance`) | **Primitives:** Base UI for everything with keyboard or focus behaviour (selects, menus, dialogs, checkboxes, toasts, tooltips), plus Tailwind with `cn()`.<br>**Interaction:** an alert dialog before anything destructive; errors shown next to the action that failed.<br>**Text:** `text-balance` on headings, `text-pretty` on paragraphs, nothing under 11px.<br>**Motion:** transform and opacity only, at most 200ms, and none under Reduce Motion.<br>**Layering and states:** a fixed z-index scale; every empty state offers one next action. |

## Rules

- **Surfaces** are layered, not outlined: the ground, the rail, then a card (`.plane`, which `Panel` uses) with a lit top
  edge and a soft shadow, then what sits on a card (`surface-2`, `surface-3`, or a wash of ink such as `bg-ink/6`). Lines
  only divide rows. Only a place to type or pick keeps an outline. There are no gradients anywhere.
- **Space, corners and lines** keep to one short scale (docs/adr/0093), and `npm run check:spacing` fails on a class off it:
  - A **card** is inset the same on every side, on every screen: `p-card`, 20px, 16px on a phone. A row of figures or a
    register in it starts on the same line as its heading. `Register` sees to that by itself, so a card never sets its own inset for one.
  - **The closer, the more related.** 6px from a label to its box, 12 between boxes side by side and between tiles of one
    kind, 16 between one field and the next and one card and the next, 12 under a card's heading, 20 either side of a line that starts a
    section, 24 between the parts of Home.
  - **Three corners, each 4px in from the last:** a card, a dialog or a strip of tabs is 12 (`rounded-card`), what sits in it is 8 (`rounded-control`: buttons,
    boxes, tabs), and a mark in that is 4 (`rounded-inner`: a tick box, a key, a menu's row). Dots and capsules are `rounded-full`.
  - **Two lines:** `line` between rows and sections, `line-bright` round a place to type, pick, tick or sign. What floats
    (a menu, a dialog, a tooltip) has `surface-3`. Always 1px.
- **What looks the same works the same** (docs/adr/0093). What is chosen, in `Tabs`, `Choice`, the rail and Settings, is raised with gold
  words. A gold fill is always a button that does something. Whatever can be pressed shows it before it is pointed at: a
  soft fill, an arrow or an underline; a quiet button is only for one beside others that show it.
- **Gold** goes on three things: the one main action of a screen, what is selected, and document numbers. A link inside
  text is underlined ink, a total is white, and a chart or bar takes the status colours or grey.
- **Statuses** are a coloured dot and the word (`StatusPill`), never colour alone. A Status column starts on the left in
  every register, right after the amount, so the dots line up. Its colour comes from the rule that owns the status.
- **Type:** Poppins for everything, in sentence case. **Orbitron** (`font-display`) is for the logo, the greeting and the
  clock only (the printed papers keep their own headings). Six sizes (docs/adr/0094): 28 for the figure
  a screen leads with, 20 for titles and totals, 16 for card headings, 14 for text and a form's section headings, 13 for
  tables and fields, 12 for sublines and table heads.
- **Icons:** Lucide, 16px beside words and 20 on its own, all at a line weight of 1.75 (set once, in `styles.css`). A box
  that finds things has a magnifier (`TextInput search`).
- **Figures** use Keystone Figures (`tabular-nums`): Poppins' digits on one width, made by
  `scripts/build-figures-font.py`, because Poppins has no tabular digits. A count on its own keeps Poppins' digits, and so
  do the papers. The amount a register is about is 14 semibold; a figure is never cut short.
- **The keystone** (`KeystoneMark`) is the signature, in two places only: behind the selected screen's icon in the rail,
  and on empty screens (`EmptyState`).
- **While Keystone opens** (`apps/keystone/index.html`, `src/styles.css`): its name, with a gold line sliding under it. It is
  in the page itself, so it is there before any code, and comes in after a quarter of a second, so a quick start does
  not flash. The line is the one motion that repeats; with less motion it stands still.
- **Screen header:** the title (a noun) with what it belongs to beside it in small grey, then the finding, the one fact
  that matters on that screen. The finding never describes the interface, and does not repeat a total shown just under it.
- **The rail** (docs/adr/0075): the brand, Go to a screen (⌘/Ctrl+K), then the screens in sections (Finance, People),
  and Settings pinned under them, each with a 16px Lucide icon at stroke 1.75 and its title in 13 semibold. A count of what waits on a screen is
  a small capsule at the row's end. Holding ⌘/Ctrl swaps the first ten icons for their key badges. A section folds under
  its heading. The foot holds a notice when there is one, then the name of whoever uses Keystone, which opens their menu.
  ⌘/Ctrl+B narrows the rail to its icons. On a phone the same list and foot are in a drawer from the left.
- **Settings** (docs/adr/0081): its list on the left under its name, a thin line, and the page on the right, every page as
  wide as the others. A page is cards of rows (`SettingRow`): what a thing is and one plain sentence on the left, its
  fields or its button on the right. A field is as wide as what it holds. What cannot be taken back is marked in red. On a
  phone the list comes first.
- **Width:** a screen is at most 1400px wide (`size.content`), in the middle of a larger window.
- **Home** is the hub: the greeting, what waits, Overview and the Activity Log as small links, the screens as tiles under
  Finance and People, then the connected systems in one row. Those are shortcuts, so nothing about their data shows; an app
  with an update has a small mark.
- **Overview** answers two questions: what needs the CEO, and how is the money. Everything else is one quiet row under a
  thin line.
- **Registers:**
  - Real `<table>` elements, with 45px rows and 1px lines. The identity column takes the spare width.
  - Where a window is too narrow for every column, the register leaves out the `detail` ones; on a phone each row stacks.
  - One `⋯` menu at the far right. Click a row, or press Enter on it, to load the record into the form. The row open in the
    form is tinted (and `aria-current`).
  - Rows that can be acted on together have a box to tick. On a phone, and in a short list such as Bank Accounts
    (`selectFirst`), the boxes stay hidden until **Select** is pressed;
    then a press on a row ticks it, and **Done** puts the boxes away.
  - A register that grows with use is `paged`: ten rows a page, or as many as chosen on that device. One about money opens on its totals
    (`FigureStrip`): Check Vouchers and Billing Statements do.
- **Light, larger, more contrast** (docs/adr/0085): each person chooses on their own device. Use the colours by their names and never a
  value; light has its own set in `tokens.json`. Text sizes, 44px touch sizes and register columns follow by themselves. A length in the
  window's size is `var(--window-w)` or `var(--window-h)`; what opens over the page takes `ui-scaled`; and what sits side
  by side goes by its container (`@min-[…px]`). Look at a changed screen in light, and at 125% with large text.
- **A few choices, one picked** (`Choice`) lie on one bar, all on view. More than about five are a list (`SelectInput`).
- **Tabs** (`Tabs`) are one recessed strip, the selected one raised with gold text. A screen whose register and form are
  each long puts them on two, the register first, and the tab names the record open in it.
- **Form and document:** side by side. The preview is pinned: it stays in view while the form scrolls (`Workspace`).
  **Pin preview** above it unpins it.
- **Buttons:** primary is flat gold with dark ink; secondary is a soft fill; quiet has none until pointed at. They are
  36px tall (28px small; 44px by touch), and scale to 0.97 when pressed. More than a few choices of the same kind go in
  one menu (`MenuButton`) or list (`SelectInput`), as Overview's New and Payroll's payslips do, not in a row of buttons.
- **Toasts** never sit over what a person is working on. They show at the bottom of the window, centred beside the
  rail, and move to the top while the bottom would cover the control in use or its form (docs/adr/0076).
- **Documents** (the voucher, the statement, the payslip) are drawn once. The same element is the live preview, the
  print and the PDF. The voucher and the statement are laid out at the paper's width (186 mm, A4 less the print
  margins) and scaled down on screen to fit the preview column, so a narrow window never rewraps or crops them. The
  payroll sheet is a landscape A4 (273 mm), and its 24-column table, wider than that, shrinks to fit across the paper.
  On paper, gold text is the darker `paperGold` (`#7d6936`), which reads at least 4.5:1 on white and on the pale gold
  band (`paperTint`) behind headings and totals. The look of the screens never reaches the papers.

## Checks

The inspector measures a production build, as people get it: the dev server's CSS isn't what ships, and the
inspector warns about it. A beta build opens every screen, and blank Firebase variables keep the records on the computer.

```bash
npm run lint:taste
VITE_KEYSTONE_CHANNEL=beta VITE_FIREBASE_API_KEY= VITE_FIREBASE_PROJECT_ID= VITE_FIREBASE_APP_ID= VITE_FIREBASE_AUTH_DOMAIN= npm run build:web
(cd apps/keystone && npx vite preview --port 4173)
CHROME_PATH=<chromium> node .agents/skills/design-taste-frontend/scripts/inspect.mjs "http://127.0.0.1:4173/#billing" --app --widths 1440,1100 --allow micro-label,palette-cream
```

Some things go against a rule of the inspector on purpose, and are allowed by name:

| Where | Allowed | Why |
|---|---|---|
| Every screen | `palette-cream` | The ink `#f6f2e9` is Keystone's text colour |
| Check Vouchers | `heavy-borders` | The printed voucher is ruled in black, as the company's cash voucher is |
| Overview, Directory, Activity Log, Bank Accounts | `hero-void` | A new Keystone has little to show there (docs/adr/0018) |
| Backup and Data, This Device, Preferences, My Profile, User Accounts | `hero-void`, `unused-canvas` | One sentence and a button or two |

Look at each screen you changed empty and full, at 1440 px, in a narrow window and on a phone. `e2e/mobile/layout.e2e.ts`
checks that nothing scrolls sideways and that every control takes a finger, at every phone and tablet size.
