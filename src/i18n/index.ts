import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import { I18nManager } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import en from './en.json';
import es from './es.json';
import fr from './fr.json';
import de from './de.json';
import ar from './ar.json';
import { LANGUAGES, type LanguageCode } from '@/lib/constants';
import { reloadApp } from '@/theme/mode';

const STORAGE_KEY = 'cs.language';
const RTL_LANGS: LanguageCode[] = ['ar'];
export const isRtlLanguage = (l: string): boolean => RTL_LANGS.includes(l as LanguageCode);
const supported = (l: string | null | undefined): l is LanguageCode => LANGUAGES.some((x) => x.code === l);

export function detectDeviceLanguage(): LanguageCode {
  const code = Localization.getLocales()[0]?.languageCode;
  return supported(code) ? code : 'en';
}

/** Read synchronously so that strings built while modules load already use the chosen language. */
function startLanguage(): LanguageCode {
  try {
    const saved = SecureStore.getItem(STORAGE_KEY);
    return supported(saved) ? saved : detectDeviceLanguage();
  } catch {
    return detectDeviceLanguage();
  }
}

const initial = startLanguage();

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, es: { translation: es }, fr: { translation: fr }, de: { translation: de }, ar: { translation: ar } },
  lng: initial,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

type LanguageState = { language: LanguageCode; isRTL: boolean; setLanguage: (l: LanguageCode) => Promise<void>; hydrate: () => Promise<void> };

function applyDirection(rtl: boolean) {
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL !== rtl) I18nManager.forceRTL(rtl);
}

export const useLanguage = create<LanguageState>((set, get) => ({
  language: initial,
  isRTL: isRtlLanguage(initial),
  setLanguage: async (language) => {
    if (language === get().language) return;
    await i18n.changeLanguage(language);
    applyDirection(isRtlLanguage(language));
    set({ language, isRTL: isRtlLanguage(language) });
    try {
      SecureStore.setItem(STORAGE_KEY, language);
      await reloadApp();
    } catch {
      /* the new language is already live; only the restart failed */
    }
  },
  hydrate: async () => applyDirection(isRtlLanguage(get().language)),
}));

export default i18n;
export const t = (key: string, opts?: Record<string, unknown>): string => String(i18n.t(key, (opts ?? {}) as never));
