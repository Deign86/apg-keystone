import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { App, buildRegistry, KeystoneStore } from '@keystone/kit';
import { memoryPlatform } from '@keystone/kit/testing';
import { changeLook, DEFAULT_LOOK, readLook } from '@keystone/ui';
import { appearanceModule } from '../src';

// The page over the look kept on this device. What each choice does to Keystone is packages/ui/test/look.test.tsx.

beforeEach(() => localStorage.clear());

async function open() {
  const store = await KeystoneStore.open(memoryPlatform().platform);

  window.location.hash = '#appearance';
  render(<App store={store} registry={buildRegistry([appearanceModule], [])} />);
  await act(async () => {});
}

const pick = (group: string, name: string) => fireEvent.click(within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name }));

it('keeps each choice as it is made, and marks it', async () => {
  await open();
  expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
  expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();

  pick('Theme', 'Light');
  pick('Text size', 'Large');
  pick('Display size', '110%');
  pick('Contrast', 'Higher');
  pick('Motion', 'Reduced');

  expect(readLook()).toEqual({ ...DEFAULT_LOOK, theme: 'light', text: 'large', size: '110', contrast: 'more', motion: 'less' });
  expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
});

it('puts back how Keystone first looks, and leaves what Preferences keeps', async () => {
  changeLook({ theme: 'light', size: '125', rows: '50', messages: 'stay' });
  await open();

  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  expect(readLook()).toEqual({ ...DEFAULT_LOOK, rows: '50', messages: 'stay' });
  expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
});
