import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// SecureStore values are limited (~2KB); Supabase sessions can exceed that, so values are chunked.
const CHUNK = 1500;
const metaKey = (k: string) => `${k}.__n`;
const sanitize = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');

export const secureStorage = {
  async getItem(rawKey: string): Promise<string | null> {
    const key = sanitize(rawKey);
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
    const n = await SecureStore.getItemAsync(metaKey(key));
    if (!n) return SecureStore.getItemAsync(key);
    const parts: string[] = [];
    for (let i = 0; i < Number(n); i++) {
      const p = await SecureStore.getItemAsync(`${key}.${i}`);
      if (p == null) return null;
      parts.push(p);
    }
    return parts.join('');
  },
  async setItem(rawKey: string, value: string): Promise<void> {
    const key = sanitize(rawKey);
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(key, value);
      return;
    }
    await secureStorage.removeItem(rawKey);
    if (value.length <= CHUNK) {
      await SecureStore.setItemAsync(key, value);
      return;
    }
    const n = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(metaKey(key), String(n));
  },
  async removeItem(rawKey: string): Promise<void> {
    const key = sanitize(rawKey);
    if (Platform.OS === 'web') {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    const n = await SecureStore.getItemAsync(metaKey(key));
    if (n) {
      for (let i = 0; i < Number(n); i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
      await SecureStore.deleteItemAsync(metaKey(key));
    }
    await SecureStore.deleteItemAsync(key);
  },
};
