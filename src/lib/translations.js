// Pure (no i18n import) so the prerender script in scripts/seo can use it from Node as well.

export const LANGUAGES = ['ar', 'en'];

/** Strip any region suffix: "ar-EG" -> "ar". */
export const baseLanguage = (lng) =>
    String(lng || '').split('-')[0].toLowerCase();

/**
 * The `lng` value of a bilingual API field: `{field}_{lng}`, then the other language, then the plain
 * `field` (objects cached before the API sent per-language keys). Empty string when there is none.
 */
export function pickTranslation(entity, field, lng) {
    if (!entity || typeof entity !== 'object') return '';

    const current = baseLanguage(lng);
    const languages = [current, ...LANGUAGES.filter((language) => language !== current)];

    for (const language of languages) {
        const value = entity[`${field}_${language}`];
        if (value) return value;
    }

    return entity[field] || '';
}
