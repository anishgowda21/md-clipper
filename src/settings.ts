export interface Settings {
  selectionFirst: boolean;
  useReadability: boolean;
  stripBoilerplate: boolean;
  includeFrontmatter: boolean;
  includeImages: boolean;
  includeLinks: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  selectionFirst: true,
  useReadability: true,
  stripBoilerplate: true,
  includeFrontmatter: false,
  includeImages: true,
  includeLinks: true,
};

export async function loadSettings(): Promise<Settings> {
  return chrome.storage.local.get<Settings>(DEFAULT_SETTINGS);
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await chrome.storage.local.set(patch);
}
