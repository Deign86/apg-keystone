import type { ModuleDef } from './registry';

// The pages of Settings (docs/adr/0079): each says on its own ModuleDef which group it is in, and one installed module
// (`collectsSettings`) shows them, as Overview shows the figures. Nothing here names a module.

/** The groups Settings lists its pages in, in order. */
export const SETTINGS_GROUPS = [
  { id: 'you', title: 'You' },
  { id: 'company', title: 'Company' },
  { id: 'admin', title: 'Admin' },
] as const;

/** Which group of Settings a page is in (`ModuleDef.settings`). */
export type SettingsGroupId = (typeof SETTINGS_GROUPS)[number]['id'];

export interface SettingsGroup {
  id: SettingsGroupId;
  title: string;
  pages: ModuleDef[];
}

/** The pages of Settings among these modules, in their groups, each group by `order`. A group with no page is left out. */
export function settingsOf(modules: readonly ModuleDef[]): SettingsGroup[] {
  return SETTINGS_GROUPS.flatMap((g) => {
    const pages = modules.filter((m) => m.settings === g.id).sort((a, b) => a.order - b.order);

    return pages.length ? [{ ...g, pages }] : [];
  });
}
