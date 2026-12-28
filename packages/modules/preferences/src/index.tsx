import { changeLook, Choice, Panel, ScreenHeader, SelectInput, SettingRow, useLook } from '@keystone/ui';
import { useKeystone, useRailPrefs, useStartScreen, type ModuleDef } from '@keystone/kit';
import { SlidersHorizontal } from 'lucide-react';

const RAIL = [{ value: 'open', label: 'Full' }, { value: 'narrow', label: 'Icons only' }] as const;

const ROWS = [{ value: '10', label: '10' }, { value: '25', label: '25' }, { value: '50', label: '50' }] as const;

const MESSAGES = [{ value: 'short', label: 'A few seconds' }, { value: 'long', label: '10 seconds' }, { value: 'stay', label: 'Until I close them' }] as const;

function Preferences() {
  const { registry } = useKeystone();
  const { start, screens, choose } = useStartScreen(registry.modules);
  const { collapsed, narrow } = useRailPrefs();
  const look = useLook();

  return (
    <>
      <ScreenHeader title="Preferences" line="How Keystone works for you on this device." />
      <Panel>
        <SettingRow title="Open Keystone on" line="The first screen you see when it starts.">
          <div className="max-w-xs"><SelectInput label="Open Keystone on" value={start} onChange={choose} options={screens.map((m) => ({ value: m.id, label: m.title }))} /></div>
        </SettingRow>
        <SettingRow title="Side menu" line="Every screen by its name, or icons only, for more room. A phone always shows the names.">
          <Choice label="Side menu" value={collapsed ? 'narrow' : 'open'} options={RAIL} onChange={(v) => narrow(v === 'narrow')} />
        </SettingRow>
        <SettingRow title="Rows in a list" line="How many records a page of a long list holds.">
          <Choice label="Rows in a list" value={look.rows} options={ROWS} onChange={(rows) => changeLook({ rows })} />
        </SettingRow>
        <SettingRow title="Messages stay for" line="The short notes at the edge of the screen, such as one saying a record was saved.">
          <Choice label="Messages stay for" value={look.messages} options={MESSAGES} onChange={(messages) => changeLook({ messages })} />
        </SettingRow>
      </Panel>
    </>
  );
}

export const preferencesModule: ModuleDef = {
  id: 'preferences',
  title: 'Preferences',
  blurb: 'The first screen, the side menu, lists and messages.',
  order: 90.2,
  opensTo: 'everyone',
  settings: 'you',
  icon: SlidersHorizontal,
  Screen: Preferences,
};
