import type { FileFilter, InternsShared, Member, ServiceProviders, SystemBridge } from '@keystone/core';

/**
 * Everything Keystone needs from the machine, implemented once for Tauri and once for the browser, so the same code
 * runs in the desktop app and in the browser preview used for development and screenshots. No part is handed it: a
 * screen gets the capabilities it uses (useKeystone), a connector the operating system alone (ConnectorEnv), and a
 * part that needs the accounts asks for the service the platform provides.
 */
export interface Platform extends SystemBridge {
  readonly kind: 'desktop' | 'browser';

  /** The member signed in to the records in the cloud (docs/adr/0009). Absent when the records are on this computer. */
  readonly who?: Member;
  /** Signing out of the records in the cloud, by hand or when Keystone sits unused (docs/adr/0012). Absent with no sign-in. */
  readonly session?: AppSession;
  /**
   * Services the platform itself offers, by published name, beside the modules' (docs/adr/0033): with a sign-in, who
   * may open the records in the cloud (`SERVICES.accounts`). Absent with no sign-in.
   */
  readonly provides?: ServiceProviders;

  /** The saved state as JSON text, or null when there is none yet. Throws when it exists but cannot be read now. */
  loadState(): Promise<string | null>;
  saveState(json: string): Promise<void>;
  /**
   * Live updates, where the saved state is shared (the records in the cloud): calls `onChange` with the whole saved
   * state as JSON text each time it changes, by anyone, and returns the way to stop. `onLive` hears whether others'
   * saves arrive as they are made (true) or live updates have stopped and the state is only read again from time to
   * time (false), each time that changes (docs/adr/0049). Absent where nobody else saves.
   */
  watchState?(onChange: (json: string) => void, onLive?: (live: boolean) => void): () => void;

  /**
   * What the interns' apps share with Keystone (docs/adr/0088): calls `onChange` with it now and each time it changes, and
   * returns the way to stop. Absent with no sign-in, or where those apps are not built in.
   */
  watchInterns?(onChange: (shared: InternsShared) => void): () => void;

  /** Card photos, kept beside the saved state. */
  putPhoto(name: string, bytes: Uint8Array): Promise<void>;
  photoUrl(name: string): Promise<string | null>;

  /**
   * Files a part keeps for a record, such as an intern's scanned papers (docs/adr/0064): in the cloud's file storage for
   * a signed-in build, where every member opens them; on this computer otherwise. Absent where neither can keep them.
   */
  readonly storedFiles?: StoredFiles;

  /** Asks where to save, then writes. Returns the file's name, or null if cancelled. */
  saveFile(suggestedName: string, bytes: Uint8Array, filters: FileFilter[]): Promise<string | null>;
  /** Asks for one file and reads it. Null if cancelled. */
  openFile(filters: FileFilter[]): Promise<{ name: string; bytes: Uint8Array } | null>;
  /** Asks for any number of files at once, each read only when asked for, so many photos are never held together. None if cancelled. */
  openFiles(filters: FileFilter[]): Promise<PickedFile[]>;
  /**
   * Prints the page as it prints now (the print stylesheet, and the @page rule in place) to a PDF, and returns its
   * bytes: real text with its fonts and lines as lines, on the pages Print makes (docs/adr/0043). The Windows desktop
   * app only; absent elsewhere, where Export PDF draws the paper instead.
   */
  printPdf?(): Promise<Uint8Array>;

  /**
   * Keystone's own updates: from its signed GitHub releases in the desktop app; in the web app, the newer build its
   * service worker has fetched (docs/adr/0047). Absent where neither applies (the dev server).
   */
  readonly updater?: AppUpdater;
  /** Adding the web app to this device's home screen (docs/adr/0047). The web app only; absent on the desktop. */
  readonly installer?: AppInstaller;
}

/**
 * How Keystone can be installed now: by the browser's own dialog (`prompt`, Chrome and Edge), or by hand from Safari's
 * Share menu (`share-menu`, an iPhone or iPad).
 */
export type InstallWay = 'prompt' | 'share-menu';

export interface AppInstaller {
  /** How Keystone can be installed now, or null when it is installed already or this browser offers no way. */
  way(): InstallWay | null;
  /** Calls `onChange` whenever `way` changes (the browser offers its dialog, Keystone was installed). Returns the way to stop. */
  watch(onChange: () => void): () => void;
  /** Opens the browser's install dialog (`way` is `prompt`). True when the person installed Keystone. */
  prompt(): Promise<boolean>;
}

/** One of several files a person picked. */
export interface PickedFile {
  name: string;
  read(): Promise<Uint8Array>;
}

export interface AppSession {
  /** How long Keystone may sit unused, with no key press, click or scroll, before it signs out by itself (ms). */
  readonly idleMs: number;
  /** Notes that Keystone was used at this time (ms since 1970), so a restart knows how long it sat unused. */
  used(at: number): void;
  /** When it was last used in any window or tab on this computer (ms since 1970), as `used` noted; 0 when never. */
  lastUsed?(): number;
  /** Ends the sign-in on this computer and reopens Keystone on the sign-in screen. Write the last save first. */
  signOut(): Promise<void>;
}

export interface AppUpdater {
  /** The version running now ("0.2.0"). */
  currentVersion(): Promise<string>;
  /** A newer published version, or null when this one is the latest. Throws when the check cannot run (offline). */
  check(): Promise<AppUpdate | null>;
}

export interface AppUpdate {
  version: string;
  /** Where to read what changed. */
  notesUrl?: string;
  /** Downloads and installs it, reporting the share done (0 to 1, null while the size is unknown), then restarts Keystone. */
  install(onProgress: (done: number | null) => void): Promise<void>;
}

/**
 * Files kept beside the records, by a path the part chooses under its own id ("interns/IN-0001/medical-k3x9.pdf"). The
 * cloud's are read only by members (storage.rules); a link to one is never handed out.
 */
export interface StoredFiles {
  /** Where they are kept: in the cloud, where every member opens them, or on this computer only. */
  readonly where: 'cloud' | 'computer';
  /** Keeps the bytes at this path, replacing any there. */
  put(path: string, bytes: Uint8Array, type: string): Promise<void>;
  /** The bytes kept at this path. Throws when there are none, or they cannot be read now. */
  read(path: string): Promise<Uint8Array>;
  /** Removes what is kept at this path; nothing when there is none. */
  remove(path: string): Promise<void>;
}
