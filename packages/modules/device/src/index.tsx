import { Button, Panel, ScreenHeader, SettingRow } from '@keystone/ui';
import { UpdateOffer, useAppUpdate, useAppVersion, useInstall, useKeystone, type ModuleDef } from '@keystone/kit';
import { MonitorSmartphone } from 'lucide-react';

/** Putting Keystone on this device's home screen (docs/adr/0047): the browser's own dialog, or by hand on an iPhone. */
function Install() {
  const { kind } = useKeystone();
  const { way, prompt } = useInstall();

  if (kind === 'desktop') return <SettingRow title="Install" line="Keystone is installed on this computer." />;

  if (way === 'share-menu') return <SettingRow title="Install" line="To open Keystone like an app, tap Share, then Add to Home Screen." />;

  if (way === null) return <SettingRow title="Install" line="Nothing to do: Keystone is installed already, or this browser does not offer to install it now." />;

  return <SettingRow title="Install" line="Keystone can open like an app on this device." action={<Button onClick={prompt}>Install Keystone</Button>} />;
}

/** The newer Keystone, when there is one; until then, that it says so by itself. */
function Updates() {
  const news = useAppUpdate();

  if (!news) return <SettingRow title="Updates" line="This Keystone does not update itself." />;

  if (news.state.step === 'idle') return <SettingRow title="Updates" line="Keystone looks for a newer version while it is open, and offers it here when one is out." />;

  return <SettingRow title="Updates"><UpdateOffer /></SettingRow>;
}

/** Keystone as it is on this computer or phone. */
function Device() {
  const version = useAppVersion();

  return (
    <>
      <ScreenHeader title="This Device" line="Keystone on the computer or phone you are using now." />
      <Panel>
        <Install />
        <SettingRow title="Version" line={version ? `Keystone ${version}` : 'Not known here.'} />
        <Updates />
      </Panel>
    </>
  );
}

export const deviceModule: ModuleDef = {
  id: 'device',
  title: 'This Device',
  blurb: 'Install Keystone here, its version and updates.',
  order: 90,
  opensTo: 'everyone',
  settings: 'you',
  icon: MonitorSmartphone,
  Screen: Device,
};
