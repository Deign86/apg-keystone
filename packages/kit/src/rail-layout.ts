import { isJsonObject, jsonText, type JsonValue } from '@keystone/core';
import type { ComponentType } from 'react';
import type { ModuleDef } from './registry';

// The rail's layout (docs/adr/0075): the screens in sections, the ten ⌘/Ctrl+number opens, and those that sit in the
// menu under the name of whoever uses Keystone. A screen says where it sits on its own ModuleDef; nothing here names one.

/** A Lucide icon, or anything drawn as one: an SVG component taking a size and a stroke width. */
export type RailIcon = ComponentType<{ size?: number | string; strokeWidth?: number | string; className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;

/** The rail's sections under their headings, in order. A screen with none sits above them, without a heading. */
export const RAIL_SECTIONS = [
  { id: 'finance', title: 'Finance' },
  { id: 'people', title: 'People' },
  { id: 'settings', title: 'Settings' },
] as const;

/** Where a screen sits: under one of the rail's sections, or `account`, in the menu under the name of whoever uses Keystone. */
export type RailSection = (typeof RAIL_SECTIONS)[number]['id'] | 'account';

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
  /** Every screen in the rail's list, in its order: ⌘/Ctrl+0–9 open the first ten by their place. */
  keyed: ModuleDef[];
  /** The screens in the menu under the name of whoever uses Keystone (`section: 'account'`), which have no key. */
  account: ModuleDef[];
}

/** How many screens have a key: ⌘/Ctrl+0 to ⌘/Ctrl+9. */
export const RAIL_KEYS = 10;

const SECTION_IDS = new Set<string>(RAIL_SECTIONS.map((s) => s.id));

/** The rail for these screens, each in its section by its `order`. A section it does not know puts it at the top. */
export function railOf(modules: readonly ModuleDef[]): RailLayout {
  const sorted = [...modules].sort((a, b) => a.order - b.order);
  const top = sorted.filter((m) => m.section !== 'account' && !SECTION_IDS.has(m.section ?? ''));
  const groups: RailGroup[] = top.length ? [{ id: 'top', title: null, modules: top }] : [];

  for (const s of RAIL_SECTIONS) {
    const under = sorted.filter((m) => m.section === s.id);

    if (under.length) groups.push({ id: s.id, title: s.title, modules: under });
  }

  return { groups, keyed: groups.flatMap((g) => g.modules), account: sorted.filter((m) => m.section === 'account') };
}

/** What a person chose for the rail on this computer: narrowed to its icons, and the sections they folded. */
export interface RailPrefs {
  collapsed: boolean;
  folded: string[];
}

const PREFS_KEY = 'keystone.rail';

/** The rail as it was left on this computer, or open with every section unfolded. Kept in the browser, never in the records. */
export function readRailPrefs(): RailPrefs {
  let saved: JsonValue = null;

  try {
    saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null');
  } catch { /* no storage here, or something else's: the rail opens as it is first seen */ }

  if (!isJsonObject(saved)) return { collapsed: false, folded: [] };

  return {
    collapsed: saved.collapsed === true,
    folded: Array.isArray(saved.folded) ? saved.folded.map(jsonText).filter(Boolean) : [],
  };
}

export function writeRailPrefs(prefs: RailPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch { /* private mode, or full: the choice lasts until Keystone closes */ }
}
