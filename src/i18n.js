import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from './locales/en.json';
import ar from './locales/ar.json';
import { LANGUAGES, baseLanguage } from './lib/translations';

export { baseLanguage };
export const SUPPORTED_LANGUAGES = LANGUAGES;
export const DEFAULT_LANGUAGE = 'ar';
const RTL_LANGUAGES = ['ar', 'he', 'fa', 'ur'];

export const isRTL = (lng) => RTL_LANGUAGES.includes(baseLanguage(lng));

i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
        resources: {
            en: { translation: en },
            ar: { translation: ar },
        },
        // Arabic unless the visitor picked English with the language switcher (remembered in
        // localStorage). The browser's language is deliberately not consulted: crawlers - Googlebot,
        // Facebook and WhatsApp link previews - run with an English browser and no storage, so detecting
        // it served them, and everyone on an English phone, the English site of an Arabic store.
        // Keep in sync with the bootstrap script in index.html.
        fallbackLng: DEFAULT_LANGUAGE,
        // Values saved as "ar-EG" by older versions still resolve to "ar".
        supportedLngs: SUPPORTED_LANGUAGES,
        load: 'languageOnly',
        nonExplicitSupportedLngs: true,
        interpolation: {
            escapeValue: false,
        },
        detection: {
            order: ['localStorage'],
            caches: ['localStorage'],
        },
    });

// Centralized Direction Handling
const applyDirection = (lng) => {
    const base = baseLanguage(lng) || DEFAULT_LANGUAGE;
    document.documentElement.setAttribute('dir', isRTL(base) ? 'rtl' : 'ltr');
    document.documentElement.setAttribute('lang', base);
};

// Run once for the language resolved during init. The bootstrap script in
// index.html has already set this before first paint; this keeps the two in
// agreement if the detector resolved something different.
applyDirection(i18n.resolvedLanguage || i18n.language);

i18n.on('languageChanged', applyDirection);

export default i18n;
