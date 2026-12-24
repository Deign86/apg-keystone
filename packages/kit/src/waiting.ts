import type { Ctx, TerminalState, WaitingItem } from '@keystone/core';
import type { ModuleDef } from './registry';

/** A record waiting on whoever uses Keystone, with the module it belongs to, which opens it. */
export interface WaitingOn extends WaitingItem { owner: ModuleDef }

/**
 * Everything the installed modules say waits on someone, the most urgent first. Home and Overview list the same. A
 * screen still to come says nothing: what it listed could not be opened.
 */
export const waitingOf = (mods: readonly ModuleDef[], state: TerminalState, ctx: Ctx): WaitingOn[] => mods
  .flatMap((m) => (m.waiting && !m.soon ? m.waiting(state, ctx).map((w) => ({ ...w, owner: m })) : []))
  .sort((a, b) => a.rank - b.rank);
