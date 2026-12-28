import { Button, changeLook, Choice, DEFAULT_LOOK, Panel, ScreenHeader, SettingRow, StatusPill, useLook, type Look } from '@keystone/ui';
import type { ModuleDef } from '@keystone/kit';
import { Palette } from 'lucide-react';

/** Keystone in small, in one theme's own colours whichever is on: the rail, a title and a card. */
function Picture({ theme }: { theme: 'dark' | 'light' }) {
  return (
    <span data-picture={theme} className="flex h-full bg-bg">
      <span className="flex w-1/4 flex-col gap-1.5 bg-rail p-2">
        <span className="h-2 w-3/4 rounded-full bg-gold" />
        <span className="h-1.5 rounded-full bg-ink/25" />
        <span className="h-1.5 rounded-full bg-ink/25" />
        <span className="h-1.5 rounded-full bg-ink/25" />
      </span>
      <span className="flex flex-1 flex-col gap-2 p-2.5">
        <span className="h-2 w-1/2 rounded-full bg-ink" />
        <span className="flex flex-1 flex-col justify-center gap-1.5 rounded-inner bg-surface-2 px-2">
          <span className="h-1.5 w-4/5 rounded-full bg-ink/25" />
          <span className="h-1.5 w-3/5 rounded-full bg-ink/25" />
        </span>
      </span>
    </span>
  );
}

const THEMES = [
  { value: 'dark', label: 'Dark', picture: <Picture theme="dark" /> },
  { value: 'light', label: 'Light', picture: <Picture theme="light" /> },
  {
    value: 'device', label: 'Same as this device', picture: (
      <>
        <span className="absolute inset-0"><Picture theme="dark" /></span>
        <span className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]"><Picture theme="light" /></span>
      </>
    ),
  },
] as const;

const TEXT = [{ value: 'small', label: 'Small' }, { value: 'default', label: 'Default' }, { value: 'large', label: 'Large' }] as const;

const SIZES = [{ value: '90', label: '90%' }, { value: '100', label: '100%' }, { value: '110', label: '110%' }, { value: '125', label: '125%' }] as const;

const CONTRAST = [{ value: 'normal', label: 'Normal' }, { value: 'more', label: 'Higher' }] as const;

const MOTION = [{ value: 'full', label: 'Full' }, { value: 'less', label: 'Reduced' }] as const;

/** What this page changes, as it is first seen: Reset puts these back, and leaves what Preferences keeps alone. */
const FIRST: Partial<Look> = { theme: DEFAULT_LOOK.theme, text: DEFAULT_LOOK.text, size: DEFAULT_LOOK.size, contrast: DEFAULT_LOOK.contrast, motion: DEFAULT_LOOK.motion };

function Appearance() {
  const look = useLook();
  const asFirst = look.theme === FIRST.theme && look.text === FIRST.text && look.size === FIRST.size && look.contrast === FIRST.contrast && look.motion === FIRST.motion;

  return (
    <>
      <ScreenHeader
        title="Appearance"
        line="How Keystone looks on this device. It changes for nobody else, and papers print the same."
        actions={<Button disabled={asFirst} onClick={() => changeLook(FIRST)}>Reset</Button>}
      />
      <Panel>
        <SettingRow title="Theme" line="Dark, light, or whichever this device uses.">
          <Choice label="Theme" value={look.theme} options={THEMES} onChange={(theme) => changeLook({ theme })} />
        </SettingRow>
        <SettingRow title="Text size" line="Makes the words larger or smaller. Buttons and spacing stay as they are.">
          <div className="flex flex-col items-start gap-3">
            <Choice label="Text size" value={look.text} options={TEXT} onChange={(text) => changeLook({ text })} />
            <div className="flex w-full max-w-md items-center gap-3 rounded-control bg-surface-2 px-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-gold-bright tabular-nums">888001</span>
                <span className="block text-xs text-pretty text-ink-2">How a record reads</span>
              </span>
              <span className="text-sm font-semibold tabular-nums">₱1,250.50</span>
              <StatusPill status="Approved" tone="good" />
            </div>
          </div>
        </SettingRow>
        <SettingRow title="Display size" line="Makes everything larger or smaller together: words, buttons and spacing.">
          <Choice label="Display size" value={look.size} options={SIZES} onChange={(size) => changeLook({ size })} />
        </SettingRow>
        <SettingRow title="Contrast" line="Higher makes grey words and outlines stronger, easier to read in a bright room.">
          <Choice label="Contrast" value={look.contrast} options={CONTRAST} onChange={(contrast) => changeLook({ contrast })} />
        </SettingRow>
        <SettingRow title="Motion" line="Reduced stops things sliding and fading.">
          <Choice label="Motion" value={look.motion} options={MOTION} onChange={(motion) => changeLook({ motion })} />
        </SettingRow>
      </Panel>
    </>
  );
}

export const appearanceModule: ModuleDef = {
  id: 'appearance',
  title: 'Appearance',
  blurb: 'Light or dark, the size of the text and of everything.',
  order: 90.1,
  opensTo: 'everyone',
  settings: 'you',
  icon: Palette,
  Screen: Appearance,
};
