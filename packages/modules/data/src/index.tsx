import { Button, Panel, ScreenHeader, SectionLabel, SettingRow, useConfirm } from '@keystone/ui';
import { count, localDate, parseBackup } from '@keystone/core';
import { useKeystone, type ModuleDef } from '@keystone/kit';
import { Database } from 'lucide-react';

function DataPanel() {
  const { state, ctx, files, backup, notify } = useKeystone();
  const confirm = useConfirm();

  const backUp = async () => {
    const name = await files.save(`keystone-backup-${localDate(new Date())}.json`, new TextEncoder().encode(JSON.stringify(state, null, 2)), [{ name: 'Keystone backup', extensions: ['json'] }]);

    if (name) notify(`Saved ${name}.`);
  };

  const restore = async () => {
    const file = await files.open([{ name: 'Keystone backup', extensions: ['json'] }]);

    if (!file) return;

    try {
      const next = parseBackup(new TextDecoder().decode(file.bytes));
      confirm({
        title: `Restore ${file.name}?`,
        body: `It holds ${count(next.cv.length, 'voucher')}, ${count(next.bs.length, 'statement')}, ${count(next.ids.length, 'ID')} and ${count(next.dir.length, 'directory record')}. Everything Keystone holds now is replaced${ctx.who ? ', for everyone who signs in' : ''}.`,
        confirm: 'Replace with backup',
        danger: true,
        onConfirm: () => { backup.restore(next); notify(`Restored ${file.name}.`); },
      });
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That file is not a Keystone backup.', 'error');
    }
  };

  return (
    <Panel>
      <SettingRow
        title="Back up"
        line="Save a copy of Keystone’s records as a file on this device."
        action={<Button onClick={backUp}>Back up data…</Button>}
      />
      <SettingRow
        grave
        title="Restore"
        line={`Replace every record Keystone holds now with the ones in a backup${ctx.who ? ', for everyone who signs in' : ''}.`}
        action={<Button kind="danger" onClick={restore}>Restore from backup…</Button>}
      />
    </Panel>
  );
}

/** Backing up and restoring the data, and the parts the registry left out. Keystone has no sample data to reset to (docs/adr/0018). */
function Data() {
  const { registry } = useKeystone();

  return (
    <>
      <ScreenHeader
        title="Backup and Data"
        line="A copy of Keystone’s records to keep, and the way back to one."
      />
      <div className="flex flex-col gap-4">
        <DataPanel />
        {registry.refused.length > 0 && (
          <Panel aria-labelledby="refused">
            <SectionLabel id="refused" className="text-bad">Not loaded</SectionLabel>
            <ul className="mt-2 mb-0 pl-4 text-[13px] text-ink-2">
              {registry.refused.map((r) => <li key={r.id}><b className="text-ink">{r.id}</b>: {r.reason}</li>)}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}

export const dataModule: ModuleDef = {
  id: 'data',
  title: 'Backup and Data',
  blurb: 'Back up what Keystone holds, or restore it.',
  order: 94,
  opensTo: 'full',
  settings: 'admin',
  icon: Database,
  Screen: Data,
};
