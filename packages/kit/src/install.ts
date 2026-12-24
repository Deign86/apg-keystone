import { useEffect, useState } from 'react';
import { useRuntime } from './context';
import type { InstallWay } from './platform';

export interface Install {
  /** How it can be installed now; null when it is installed already, or cannot be from here. */
  way: InstallWay | null;
  /** Opens the browser's own dialog (`way` is `prompt`). */
  prompt: () => void;
}

/**
 * How Keystone can be put on this device's home screen now (docs/adr/0047), followed as it changes: the
 * browser offers its dialog a moment after the start, and Keystone is installed.
 */
export function useInstall(): Install {
  const { platform } = useRuntime();
  const { installer } = platform;
  const [way, setWay] = useState<InstallWay | null>(() => installer?.way() ?? null);

  useEffect(() => {
    if (!installer) return;
    setWay(installer.way());

    return installer.watch(() => setWay(installer.way()));
  }, [installer]);

  return { way, prompt: () => void installer?.prompt() };
}
