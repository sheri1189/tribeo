import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import { I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import en from './en.json';
import ur from './ur.json';
import type { LanguageCode } from '@/lib/constants';

const STORAGE_KEY = 'circlesync.language';
const RTL_LANGS: LanguageCode[] = ['ur'];
export const isRtlLanguage = (l: string): boolean => RTL_LANGS.includes(l as LanguageCode);

export function detectDeviceLanguage(): LanguageCode {
  const code = Localization.getLocales()[0]?.languageCode ?? 'en';
  return code === 'ur' ? 'ur' : 'en';
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ur: { translation: ur } },
  lng: detectDeviceLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

type LanguageState = { language: LanguageCode; isRTL: boolean; hydrated: boolean; setLanguage: (l: LanguageCode) => Promise<void>; hydrate: () => Promise<void> };

function applyDirection(rtl: boolean) {
  // Layout direction is also applied via the root view `direction` style so a switch works without restart.
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL !== rtl) I18nManager.forceRTL(rtl);
}

export const useLanguage = create<LanguageState>((set) => ({
  language: detectDeviceLanguage(),
  isRTL: isRtlLanguage(detectDeviceLanguage()),
  hydrated: false,
  setLanguage: async (language) => {
    await i18n.changeLanguage(language);
    applyDirection(isRtlLanguage(language));
    set({ language, isRTL: isRtlLanguage(language) });
    await AsyncStorage.setItem(STORAGE_KEY, language);
  },
  hydrate: async () => {
    const saved = (await AsyncStorage.getItem(STORAGE_KEY)) as LanguageCode | null;
    const language = saved ?? detectDeviceLanguage();
    await i18n.changeLanguage(language);
    set({ language, isRTL: isRtlLanguage(language), hydrated: true });
  },
}));

export default i18n;
export const t = (key: string, opts?: Record<string, unknown>): string => String(i18n.t(key, (opts ?? {}) as never));
