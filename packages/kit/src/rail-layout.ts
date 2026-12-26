import { kept, useKept } from '@keystone/ui';
import { isJsonObject, jsonText, type JsonValue } from '@keystone/core';
import { useMemo, type ComponentType } from 'react';
import type { ModuleDef } from './registry';
import { settingsOf } from './settings-layout';

// The rail's layout (docs/adr/0075): the screens in sections, the ten ⌘/Ctrl+number opens, the one pinned at the foot
// (Settings, docs/adr/0081), and those that sit in the menu under the name of whoever uses Keystone. A screen says where
// it sits on its own ModuleDef; nothing here names one.

/** A Lucide icon, or anything drawn as one: an SVG component taking a size and a stroke width. */
export type RailIcon = ComponentType<{ size?: number | string; strokeWidth?: number | string; className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;

/** The rail's sections under their headings, in order. A screen with none sits above them, without a heading. */
export const RAIL_SECTIONS = [
  { id: 'finance', title: 'Finance' },
  { id: 'people', title: 'People' },
  { id: 'interns', title: 'Interns' },
] as const;

/**
 * Where a screen sits: under one of the rail's sections; `foot`, pinned under the list, where it never scrolls away; or
 * `account`, in the menu under the name of whoever uses Keystone.
 */
export type RailSection = (typeof RAIL_SECTIONS)[number]['id'] | 'foot' | 'account';

export interface RailGroup {
  /** `top` for the screens without a section, else the section's id. */
  id: string;
  /** The section's heading; none for the screens at the top. */
  title: string | null;
  modules: ModuleDef[];
}

export interface RailLayout {
  /** The rail's list: the screens without a section, then each section that has any, in `RAIL_SECTIONS` order. */
  groups: RailGroup[];
  /** The screens pinned under the list, above the name of whoever uses Keystone (`section: 'foot'`). */
  foot: ModuleDef[];
  /** Every screen in the rail's list, then those at its foot, in its order: ⌘/Ctrl+0–9 open the first ten by their place. */
  keyed: ModuleDef[];
  /** The screens in the menu under the name of whoever uses Keystone (`section: 'account'`), which have no key. */
  account: ModuleDef[];
  /** The module that shows the pages of Settings (`collectsSettings`), if one is installed. */
  settings?: ModuleDef;
  /** The pages it shows, which the rail does not list. Empty without it: they are then listed under "Settings" here. */
  pages: ModuleDef[];
}

/** How many screens have a key: ⌘/Ctrl+0 to ⌘/Ctrl+9. */
export const RAIL_KEYS = 10;

const SECTION_IDS = new Set<string>(RAIL_SECTIONS.map((s) => s.id));

/**
 * The rail for these screens, each in its section by its `order`. A section it does not know puts it at the top. The
 * pages of Settings are left to the module that shows them; with none installed, they are a section of their own, last,
 * so taking that module out loses no page.
 */
export function railOf(modules: readonly ModuleDef[]): RailLayout {
  const sorted = [...modules].sort((a, b) => a.order - b.order);
  const settings = sorted.find((m) => m.collectsSettings);
  const pages = settingsOf(sorted).flatMap((g) => g.pages);
  const top = sorted.filter((m) => m.section !== 'account' && m.section !== 'foot' && !SECTION_IDS.has(m.section ?? '') && !pages.includes(m));
  const groups: RailGroup[] = top.length ? [{ id: 'top', title: null, modules: top }] : [];

  for (const s of RAIL_SECTIONS) {
    const under = sorted.filter((m) => m.section === s.id);

    if (under.length) groups.push({ id: s.id, title: s.title, modules: under });
  }

  const loose = settings ? [] : pages.filter((m) => m.section !== 'account');

  if (loose.length) groups.push({ id: 'settings', title: 'Settings', modules: loose });
  const foot = sorted.filter((m) => m.section === 'foot');

  return {
    groups, foot, keyed: [...groups.flatMap((g) => g.modules), ...foot], account: sorted.filter((m) => m.section === 'account'),
    settings, pages: settings ? pages : [],
  };
}

/** The id of the rail's entry for the screen that is open: Settings' for one of its pages, else the screen's own. */
export const railEntryOf = (layout: RailLayout, route: string): string =>
  (layout.settings && layout.pages.some((m) => m.id === route) ? layout.settings.id : route);

/** What a person chose for the rail on this computer: narrowed to its icons, and the sections they folded. */
export interface RailPrefs {
  collapsed: boolean;
  folded: string[];
}

/** Where they are kept: this device, never the records. */
const RAIL_KEPT = kept('keystone.rail');

/** The rail as it was left on this computer, or open with every section unfolded. */
export function railPrefsIn(text: string | null): RailPrefs {
  let saved: JsonValue = null;

  try {
    saved = JSON.parse(text ?? 'null');
  } catch { /* something else's: the rail opens as it is first seen */ }

  if (!isJsonObject(saved)) return { collapsed: false, folded: [] };

  return {
    collapsed: saved.collapsed === true,
    folded: Array.isArray(saved.folded) ? saved.folded.map(jsonText).filter(Boolean) : [],
  };
}

/** The rail as it is on this device, drawn again as it changes, and the ways to change it: its button, ⌘/Ctrl+B, and Preferences. */
export function useRailPrefs() {
  const text = useKept(RAIL_KEPT);
  const prefs = useMemo(() => railPrefsIn(text), [text]);

  return useMemo(() => ({ ...prefs, ...RAIL_CHANGES }), [prefs]);
}

const changeRail = (next: (p: RailPrefs) => RailPrefs) => RAIL_KEPT.set(JSON.stringify(next(railPrefsIn(RAIL_KEPT.get()))));

const RAIL_CHANGES = {
  /** Narrows it to its icons, or opens it. */
  narrow: (collapsed: boolean) => changeRail((p) => ({ ...p, collapsed })),
  toggle: () => changeRail((p) => ({ ...p, collapsed: !p.collapsed })),
  fold: (section: string) => changeRail((p) => ({ ...p, folded: p.folded.includes(section) ? p.folded.filter((f) => f !== section) : [...p.folded, section] })),
};
