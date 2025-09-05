import type { ExtensionStorage } from './types';

const STORAGE_KEYS = {
  orders: 'doordash_orders',
  frequentItems: 'frequent_items',
  lastSync: 'last_sync',
  settings: 'settings',
} as const;

const DEFAULT_SETTINGS = {
  maxOrdersToAnalyze: 30,
  maxDaysToAnalyze: 90,
};

class StorageManager {
  async get<K extends keyof ExtensionStorage>(
    key: K
  ): Promise<ExtensionStorage[K] | null> {
    try {
      const storageKey = STORAGE_KEYS[key];
      const result = await chrome.storage.local.get([storageKey]);
      return result[storageKey] || null;
    } catch (error) {
      console.error(`Error getting ${key} from storage:`, error);
      return null;
    }
  }

  async set<K extends keyof ExtensionStorage>(
    key: K,
    value: ExtensionStorage[K]
  ): Promise<void> {
    try {
      const storageKey = STORAGE_KEYS[key];
      await chrome.storage.local.set({ [storageKey]: value });
    } catch (error) {
      console.error(`Error setting ${key} to storage:`, error);
      throw error;
    }
  }

  async getAll(): Promise<Partial<ExtensionStorage>> {
    try {
      const result = await chrome.storage.local.get(Object.values(STORAGE_KEYS));
      return {
        orders: result[STORAGE_KEYS.orders] || [],
        frequentItems: result[STORAGE_KEYS.frequentItems] || [],
        lastSync: result[STORAGE_KEYS.lastSync] ? new Date(result[STORAGE_KEYS.lastSync]) : undefined,
        settings: { ...DEFAULT_SETTINGS, ...result[STORAGE_KEYS.settings] },
      };
    } catch (error) {
      console.error('Error getting all data from storage:', error);
      return {};
    }
  }

  async clear(): Promise<void> {
    try {
      await chrome.storage.local.clear();
    } catch (error) {
      console.error('Error clearing storage:', error);
      throw error;
    }
  }

  async getStorageUsage(): Promise<number> {
    try {
      const usage = await chrome.storage.local.getBytesInUse();
      return usage;
    } catch (error) {
      console.error('Error getting storage usage:', error);
      return 0;
    }
  }
}

export const storage = new StorageManager();