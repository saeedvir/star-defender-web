import { createDefaultSaveData, sanitizeSaveData } from './rules';
import type { SaveData } from './types';

const STORAGE_KEY = 'star_vanguard_save_v1';

export class SaveManager {
  static load(): SaveData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSaveData();
      return sanitizeSaveData(JSON.parse(raw));
    } catch {
      return createDefaultSaveData();
    }
  }

  static save(data: SaveData): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeSaveData(data)));
    } catch {
      // Ignore storage quota or sandbox errors cleanly
    }
  }

  static reset(): SaveData {
    const fresh = createDefaultSaveData();
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    return fresh;
  }
}
