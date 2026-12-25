import { kept, useKept } from '@keystone/ui';
import { railOf } from './rail-layout';
import type { ModuleDef } from './registry';

// The screen Keystone opens on, on this device (docs/adr/0085): Home, or the one a person chose.

const KEPT = kept('keystone.start');

/** The screens it may open on: those in the rail's list that are open to whoever is signed in. Settings, one's own pages and another app's (`away`) are not. */
export const startScreens = (modules: readonly ModuleDef[]): ModuleDef[] => railOf(modules).groups.flatMap((g) => g.modules).filter((m) => !m.soon && !m.settings && !m.away);

/** The id of the first screen among these: the one chosen while it is open to them, else Home, else the first there is. */
export function startScreenOf(modules: readonly ModuleDef[], chosen: string | null = KEPT.get()): string {
  const screens = startScreens(modules);

  return (screens.find((m) => m.id === chosen) ?? modules.find((m) => m.id === 'home') ?? modules[0])?.id ?? '';
}

/** The screen Keystone opens on here, the ones it may, and the way to choose another. */
export function useStartScreen(modules: readonly ModuleDef[]) {
  const chosen = useKept(KEPT);

  return { start: startScreenOf(modules, chosen), screens: startScreens(modules), choose: KEPT.set };
}
