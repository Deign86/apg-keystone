// @keystone/kit: the app runtime every module and connector builds on. It knows no
// module and no connector; parts reach each other only through what it offers here.

export { App } from './App';

export { KeystoneStore, type Outcome } from './store';

export { buildRegistry, documentLayout, findService, opensFor, providersFor, registryFor, type ModuleApp, type ModuleDef, type Registry } from './registry';

export { RAIL_KEYS, RAIL_SECTIONS, railOf, useRailPrefs, type RailGroup, type RailIcon, type RailLayout, type RailSection } from './rail-layout';

export { SETTINGS_GROUPS, settingsOf, type SettingsGroup, type SettingsGroupId } from './settings-layout';

export { startScreenOf, useStartScreen } from './start-screen';

export { ModuleScreen } from './Shell';

export { useInstall, type Install } from './install';

export { UpdateOffer, useAppUpdate, useAppVersion } from './UpdateNotice';

export { comingSoon } from './ComingSoon';

export { waitingOf, type WaitingOn } from './waiting';

export {
  useChangedScreens, useDraft, useKeystone, useModuleApp, usePhoto, type Backup, type Files, type Photos,
} from './context';

export { BankAccountPicker, ConnectorShortcut, eSignedBy, ESignChecks, Feed, FormCard, LineEditor, PaperActions, SignatoryPicker, useESigns, Workspace, type ESigns } from './components';

export { AUTOSAVE_MS, SaveDraftButton, SavedDrafts, useSavedDrafts, type SavedDraftsApi, type SavedDraftsOf } from './drafts';

export { amountColumn, FitWidth, FullPage, LandscapePage, Letterhead, Lines, Meta, orDash, paperHeading, paperLabel, paperStripe, paperValue, Sheet, SignatureImage, Signatures, trimSignature, TwoUp, type LineColumn } from './documents';

export { SIGNATURE_PIXELS, SignaturePad } from './signature-pad';

export { Fills, usePaperPart } from './parts';

export { FileLine, NoStorage, PickFile, useKeptFiles, type FileToKeep } from './kept-files';

export { dataUrlBytes, drawPhoto, KEPT_IN_RECORD, openPhoto, readForRecord } from './photo';

export { printElement, savePdf } from './output';

export { boldRuns, plain, saveWord, splitLines, WORD_FILES, wordBytes, type WordBlock, type WordCell, type WordDocument, type WordRun } from './word';

export type { AppInstaller, AppSession, AppUpdate, AppUpdater, InstallWay, PickedFile, Platform, StoredFiles } from './platform';
