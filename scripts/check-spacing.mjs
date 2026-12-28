#!/usr/bin/env node
// Holds the screens to one set of corners, spaces, text sizes and icons (docs/adr/0093 and 0094, docs/DESIGN.md), so
// they cannot drift apart again one class at a time. The papers keep the measures they have always been printed at.
//
//   node scripts/check-spacing.mjs   exit 1, naming each class that is off the scale and what to use instead

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const SCREENS = ['packages/ui/src', 'packages/kit/src', 'packages/modules', 'packages/connectors', 'apps/keystone/src'];

/** Drawn at a paper's size, not a screen's. */
const PAPER = /Paper[^/]*\.tsx$|kit\/src\/documents\.tsx$/;

const RULES = [
  {
    // rounded, rounded-md, rounded-[7px], rounded-t-lg; not rounded-card, -control, -inner, -full or -none.
    off: /(?<![\w-])rounded(?:-(?:[trblse]|[tb][lr]|[se][se]))?(?:-(?!(?:[trblse]|[tb][lr]|[se][se]|card|control|inner|full|none)(?![\w-]))[\w[\].%]+|(?=[\s'"`]))(?![\w-])/g,
    say: 'use rounded-card, rounded-control, rounded-inner or rounded-full',
  },
  {
    // p-[18px], -mx-[18px], gap-[7px]. A length worked out from the window (calc, max, env) is not on a scale.
    off: /(?<![\w-])-?(?:[pm][xytrbl]?|gap(?:-[xy])?)-\[[\d.]+(?:px|rem)\]/g,
    say: "use a step of the scale, or p-card for a card's inset",
  },
  {
    off: /(?<![\w-])-?(?:[pm][xytrbl]?|gap(?:-[xy])?)-(?:3\.5|4\.5|5\.5|7|9)(?![\w.])/g,
    say: 'between two steps: use 3, 4, 5, 6 or 8',
  },
  {
    // A figure that shrinks to fit its card says so with clamp().
    off: /(?<![\w-])text-(?:lg|[2-9]xl|\[(?!(?:13|28)px\])[\d.]+(?:px|rem)\])(?![\w-])/g,
    say: 'use text-xs (12), text-[13px], text-sm (14), text-base (16), text-xl (20) or text-[28px]',
  },
  {
    // 11 is a tick in its box, 13 the picked screen's icon inside the keystone.
    off: /(?<![\w-])(?:strokeWidth=\{[^}]*\}|size=\{(?:12|14|15|17|18|19)\})/g,
    say: 'an icon is 16 beside words and 20 on its own, in the one line weight',
  },
];

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (e.isDirectory()) return ['node_modules', 'test', 'dist'].includes(e.name) ? [] : files(join(dir, e.name));

  return e.name.endsWith('.tsx') ? [join(dir, e.name)] : [];
});

const found = [];

for (const path of SCREENS.flatMap((d) => files(join(root, d)))) {
  const name = relative(root, path).replaceAll('\\', '/');

  if (PAPER.test(name)) continue;

  readFileSync(path, 'utf8').split('\n').forEach((line, i) => {
    if (/^\s*(?:\/\/|\*|\/\*)/.test(line)) return;

    for (const { off, say } of RULES) for (const [cls] of line.matchAll(off)) found.push(`${name}:${i + 1}: ${cls}: ${say}`);
  });
}

if (found.length) {
  console.error(`Off the design system's spaces, corners, text sizes and icons (docs/DESIGN.md):\n  ${found.join('\n  ')}`);
  process.exit(1);
}

console.log('Every screen keeps to the spaces, corners, text sizes and icons of the design system.');
