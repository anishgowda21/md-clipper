export interface Settings {
  selectionFirst: boolean;
  useReadability: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  selectionFirst: true,
  useReadability: true,
};

export async function loadSettings(): Promise<Settings> {
  return chrome.storage.local.get<Settings>(DEFAULT_SETTINGS);
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await chrome.storage.local.set(patch);
}
