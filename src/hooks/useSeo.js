import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { baseLanguage } from '@/lib/translations';
import {
    DEFAULT_IMAGE,
    OG_LOCALES,
    PAGE_JSONLD_ID,
    absoluteUrl,
    pageTitle,
    serializeJsonLd,
    toMetaDescription,
} from '@/lib/seo';

/**
 * Sets the page's SEO tags: title, description, canonical URL, Open Graph, robots and the page's
 * structured data.
 *
 * Every public page calls this; pages nobody should find in Google (account, cart, checkout, search,
 * not found) pass `noindex`. index.html, and for crawlers the prerendered copy of each page
 * (scripts/seo), already contains the same tags: this rewrites them in place, so there is never a
 * second <title> or canonical.
 *
 * When the page unmounts the tags go back to the site defaults, so a page can never leave its own
 * title, canonical or structured data behind on the next one.
 *
 * @param {object}  options
 * @param {string}  options.title       Page title without the brand; "| فولتا" / "| Volta" is added.
 * @param {string}  options.description Any text: formatting and emoji are removed and it is cut to ~155 chars.
 * @param {string}  [options.image]     Absolute URL for link previews.
 * @param {string}  [options.type]      og:type: website, product, article.
 * @param {string}  [options.canonical] Path of the canonical URL; defaults to the current path.
 * @param {boolean} [options.noindex]   Keep the page out of search results.
 * @param {object}  [options.jsonLd]    Structured data for this page (see the builders in lib/seo.js).
 * @param {boolean} [options.ready]     False while the page's data is still loading: the tags are left
 *                                      alone so a half-loaded page never replaces the prerendered ones.
 */
export default function useSeo({
    title,
    description,
    image,
    type = 'website',
    canonical,
    noindex = false,
    jsonLd = null,
    ready = true,
} = {}) {
    const { pathname } = useLocation();
    const { t, i18n } = useTranslation();
    const lng = baseLanguage(i18n.resolvedLanguage || i18n.language) === 'en' ? 'en' : 'ar';

    useEffect(() => {
        if (!ready) return undefined;

        const fullTitle = pageTitle(title, lng) || t('seo.home_title');
        const url = absoluteUrl(canonical ?? pathname);

        applyTags({
            title: fullTitle,
            description: toMetaDescription(description || t('seo.default_description')),
            image: image || DEFAULT_IMAGE,
            type,
            url,
            noindex,
            locale: OG_LOCALES[lng],
            jsonLd,
        });

        return () =>
            applyTags({
                title: t('seo.home_title'),
                description: t('seo.default_description'),
                image: DEFAULT_IMAGE,
                type: 'website',
                url: absoluteUrl('/'),
                noindex: false,
                locale: OG_LOCALES[lng],
                jsonLd: null,
            });
        // jsonLd is compared by content: callers build it inline on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, pathname, canonical, title, description, image, type, noindex, lng, t, JSON.stringify(jsonLd)]);
}

function applyTags({ title, description, image, type, url, noindex, locale, jsonLd }) {
    document.title = title;

    upsert('meta', 'name', 'description', 'content', description);
    upsert('meta', 'property', 'og:title', 'content', title);
    upsert('meta', 'property', 'og:description', 'content', description);
    upsert('meta', 'property', 'og:url', 'content', url);
    upsert('meta', 'property', 'og:type', 'content', type);
    upsert('meta', 'property', 'og:image', 'content', image);
    upsert('meta', 'property', 'og:locale', 'content', locale);

    // A noindex page has no canonical: the two would contradict each other.
    if (noindex) {
        upsert('meta', 'name', 'robots', 'content', 'noindex, follow');
        document.head.querySelector('link[rel="canonical"]')?.remove();
    } else {
        // Leaving a stale noindex behind would quietly deindex the site.
        document.head.querySelector('meta[name="robots"]')?.remove();
        upsert('link', 'rel', 'canonical', 'href', url);
    }

    let script = document.getElementById(PAGE_JSONLD_ID);
    if (!jsonLd) {
        script?.remove();
        return;
    }
    if (!script) {
        script = document.createElement('script');
        script.type = 'application/ld+json';
        script.id = PAGE_JSONLD_ID;
        document.head.appendChild(script);
    }
    script.textContent = serializeJsonLd(jsonLd);
}

function upsert(tagName, keyAttr, keyValue, valueAttr, value) {
    if (value == null || value === '') return;

    let el = document.head.querySelector(`${tagName}[${keyAttr}="${keyValue}"]`);
    if (!el) {
        el = document.createElement(tagName);
        el.setAttribute(keyAttr, keyValue);
        document.head.appendChild(el);
    }
    el.setAttribute(valueAttr, value);
}
