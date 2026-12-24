import { describe, expect, it } from 'vitest';
import { type Ctx } from '@keystone/core';
import { directoryModule } from '../src';
import { sampleState } from '@keystone/core/sample';

const ctx: Ctx = { now: () => new Date(2026, 9, 30, 9, 5) };
const state = () => sampleState();

describe('directory', () => {
  it('contributes its home stat, and no figure to Overview, which says only what needs someone', () => {
    expect(directoryModule.figure).toBeUndefined();
    expect(directoryModule.stat!(state(), ctx, [])).toEqual(['Records', '11']);
  });

  it('counts what is there, not what the sample had', () => {
    const s = { ...state(), dir: state().dir.filter((r) => r.type !== 'Vendor') };
    expect(directoryModule.stat!(s, ctx, [])).toEqual(['Records', '7']);
  });
});
