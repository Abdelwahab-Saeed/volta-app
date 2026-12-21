// Everything search engines and link previews read about a page: URLs, titles, descriptions, structured
// data and the <head> tags themselves.
//
// Pure, with relative imports only, because it runs in three places that must agree exactly:
//   - the app, through useSeo (src/hooks/useSeo.js), while people browse;
//   - vite.config.js, which writes the default tags into index.html at build time;
//   - scripts/seo/build.mjs, which writes a ready-made HTML file per page for crawlers and the sitemap.

import { pickTranslation } from './translations.js';
import { escapeHtml, richTextToPlain } from './richText.js';
import { contactInfo } from './contact.js';

export const SITE_URL = 'https://www.volta-eg.com';
export const BRAND = { ar: 'فولتا', en: 'Volta' };
export const DEFAULT_IMAGE = `${SITE_URL}/Logo.png`;
export const OG_LOCALES = { ar: 'ar_EG', en: 'en_US' };

/** Ids of the <script type="application/ld+json"> tags, so each is replaced and never duplicated. */
export const SITE_JSONLD_ID = 'site-jsonld';
export const PAGE_JSONLD_ID = 'page-jsonld';

// ---------------------------------------------------------------------------------------------------------
// URLs. The id comes first and is what the page looks the record up by; the slug after it is only for
// people and search engines. Old links (/product/12) and links with an outdated slug keep working: the page
// moves to its canonical URL.

const withSlug = (base, entity) =>
    entity?.id == null ? base : `${base}/${entity.id}${entity.slug ? `-${entity.slug}` : ''}`;

export const productPath = (product) => withSlug('/product', product);
export const categoryPath = (category) => withSlug('/category', category);
export const postPath = (post) => withSlug('/blog', post);
export const absoluteUrl = (path) => SITE_URL + (path === '/' ? '/' : path);

/** "12-voltage-stabilizer" -> "12". Null when the parameter does not start with an id. */
export function idFromParam(param) {
    const match = /^(\d+)(?:-|$)/.exec(String(param ?? ''));
    return match ? match[1] : null;
}

export const imageUrl = (imagesUrl, path) => (path ? `${imagesUrl}/${path}` : undefined);

// ---------------------------------------------------------------------------------------------------------
// Texts

const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;

/** Plain text: formatting, emoji and the "|" name separators removed, whitespace collapsed. */
export function toPlainText(text) {
    return richTextToPlain(text)
        .replace(EMOJI, '')
        .replace(/\s*[|•]\s*/g, ' - ')
        .replace(/\s+/g, ' ')
        .replace(/^[\s-]+|[\s-]+$/g, '')
        .trim();
}

/** Cuts on a word boundary and adds an ellipsis; texts that fit are returned as they are. */
export function truncate(text, max) {
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    const space = cut.lastIndexOf(' ');
    return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,،.:;-]+$/, '')}…`;
}

/** A search-result description: plain text, about 155 characters. */
export const toMetaDescription = (text, max = 155) => truncate(toPlainText(text), max);

/**
 * A short product/category name for titles and alt texts. Names are written as
 * "Product | selling point | warranty | English name"; the first part is the name itself.
 */
export function shortName(name, max = 70) {
    const first = String(name ?? '').split('|')[0];
    return truncate(toPlainText(first), max);
}

/**
 * "Product | selling point | warranty | English name" -> { title: "Product", details: [the rest] }, for
 * the product page's heading and the tags under it. A name without "|" is all title.
 */
export function splitProductName(name) {
    const [title = '', ...details] = String(name ?? '')
        .split('|')
        .map((part) => part.replace(EMOJI, '').replace(/\s+/g, ' ').trim())
        .filter(Boolean);
    return { title, details: [...new Set(details)] };
}

/** "Title | فولتا", unless the title already names the brand. */
export function pageTitle(title, lng = 'ar') {
    if (!title) return '';
    if (/volta|فولتا/i.test(title)) return title;
    return `${title} | ${BRAND[lng === 'en' ? 'en' : 'ar']}`;
}

/** Title and description of a record, preferring the admin's SEO texts. */
export function recordSeo(record, lng, { nameField = 'name' } = {}) {
    const metaTitle = toPlainText(pickTranslation(record, 'meta_title', lng));
    const metaDescription = pickTranslation(record, 'meta_description', lng);

    return {
        title: metaTitle || shortName(pickTranslation(record, nameField, lng)),
        description: toMetaDescription(metaDescription || pickTranslation(record, 'description', lng)),
    };
}

/** "VOLTAFY" when the product is named so, otherwise "VOLTA": the two brands Volta sells. */
export function productBrand(product) {
    const names = `${product?.name_en ?? ''} ${product?.name_ar ?? ''} ${product?.name ?? ''}`;
    return /voltafy/i.test(names) ? 'VOLTAFY' : 'VOLTA';
}

// ---------------------------------------------------------------------------------------------------------
// Structured data (schema.org JSON-LD)

const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;

/** Fallbacks for /api/settings; the prerender script passes the live settings. */
export const DEFAULT_SOCIAL_PROFILES = [
    'https://www.facebook.com/voltastabilizer',
    'https://www.instagram.com/volta.stabilizers',
    'https://www.youtube.com/@Voltastabilizer',
    'https://www.tiktok.com/@voltaa10',
];

/** The company (a store with an address in Beni Suef) and the website. Same on every page. */
export function siteJsonLd(settings = {}) {
    const social = ['facebook', 'instagram', 'youtube', 'tiktok', 'twitter']
        .map((key) => settings[key])
        .filter((url) => typeof url === 'string' && /^https?:\/\//.test(url))
        .map((url) => url.replace(/\/+$/, ''));
    const contact = contactInfo(settings);

    return {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Store',
                '@id': ORGANIZATION_ID,
                name: 'Volta',
                alternateName: ['فولتا', 'شركة فولتا للاستبليزر وحلول الكهرباء'],
                url: `${SITE_URL}/`,
                logo: DEFAULT_IMAGE,
                image: DEFAULT_IMAGE,
                description:
                    'شركة فولتا للاستبليزر وحلول الكهرباء: مثبتات الجهد الكهربائي (الاستبليزر)، المحولات، وأجهزة الحماية الكهربائية في مصر.',
                foundingDate: '2011',
                telephone: contact.phoneInternational,
                email: contact.email,
                address: {
                    '@type': 'PostalAddress',
                    streetAddress: 'Villa No. 869, 3rd District (Consultants’ Area)',
                    addressLocality: 'New Beni Suef City',
                    addressRegion: 'Beni Suef',
                    addressCountry: 'EG',
                },
                areaServed: { '@type': 'Country', name: 'Egypt' },
                contactPoint: [
                    {
                        '@type': 'ContactPoint',
                        telephone: contact.phoneInternational,
                        email: contact.email,
                        contactType: 'customer service',
                        areaServed: 'EG',
                        availableLanguage: ['ar', 'en'],
                    },
                    {
                        // The WhatsApp number, where orders and quotes are handled.
                        '@type': 'ContactPoint',
                        telephone: contact.whatsappInternational,
                        contactType: 'sales',
                        areaServed: 'EG',
                        availableLanguage: ['ar'],
                    },
                ],
                // The general policy; the page lists the exceptions (inverters).
                hasMerchantReturnPolicy: {
                    '@type': 'MerchantReturnPolicy',
                    applicableCountry: 'EG',
                    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
                    merchantReturnDays: 14,
                    merchantReturnLink: `${SITE_URL}/return-policy`,
                },
                sameAs: social.length ? social : DEFAULT_SOCIAL_PROFILES,
            },
            {
                '@type': 'WebSite',
                '@id': WEBSITE_ID,
                url: `${SITE_URL}/`,
                name: 'Volta',
                alternateName: ['فولتا', 'volta-eg.com'],
                inLanguage: 'ar',
                publisher: { '@id': ORGANIZATION_ID },
            },
        ],
    };
}

/** items: [{ name, path }], first one the home page. */
export function breadcrumbJsonLd(items) {
    return {
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.name,
            item: absoluteUrl(item.path),
        })),
    };
}

export function productJsonLd(product, { lng, imagesUrl, category }) {
    const url = absoluteUrl(productPath(product));
    const images = [product.image, ...(product.extra_images ?? []).map((extra) => extra?.image)]
        .filter(Boolean)
        .map((path) => imageUrl(imagesUrl, path));
    const price = product.final_price ?? product.price;
    const shipping = Number(product.shipping_cost ?? 0);

    return {
        '@type': 'Product',
        '@id': `${url}#product`,
        name: shortName(pickTranslation(product, 'name', lng), 150),
        description: truncate(toPlainText(pickTranslation(product, 'description', lng)), 1000) || undefined,
        image: images.length ? images : undefined,
        sku: String(product.id),
        brand: { '@type': 'Brand', name: productBrand(product) },
        category: category ? pickTranslation(category, 'name', lng) || undefined : undefined,
        url,
        offers: {
            '@type': 'Offer',
            url,
            priceCurrency: 'EGP',
            price: price != null ? String(price) : undefined,
            availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: { '@id': ORGANIZATION_ID },
            shippingDetails: {
                '@type': 'OfferShippingDetails',
                // Shipping is charged per piece; 0 means free shipping.
                shippingRate: { '@type': 'MonetaryAmount', value: String(shipping), currency: 'EGP' },
                shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'EG' },
            },
        },
    };
}

export function articleJsonLd(post, { lng, imagesUrl }) {
    const url = absoluteUrl(postPath(post));
    const { title, description } = recordSeo(post, lng, { nameField: 'title' });

    return {
        '@type': 'BlogPosting',
        '@id': `${url}#article`,
        headline: truncate(toPlainText(pickTranslation(post, 'title', lng)) || title, 110),
        description,
        image: post.image ? [imageUrl(imagesUrl, post.image)] : [DEFAULT_IMAGE],
        datePublished: toIsoDate(post.created_at),
        dateModified: toIsoDate(post.updated_at ?? post.created_at),
        inLanguage: lng,
        url,
        mainEntityOfPage: url,
        author: { '@type': 'Organization', name: 'Volta', url: `${SITE_URL}/` },
        publisher: { '@id': ORGANIZATION_ID },
    };
}

export function collectionJsonLd({ name, description, path, products = [] }) {
    return {
        '@type': 'CollectionPage',
        '@id': `${absoluteUrl(path)}#collection`,
        name,
        description: description || undefined,
        url: absoluteUrl(path),
        isPartOf: { '@id': WEBSITE_ID },
        mainEntity: products.length
            ? {
                '@type': 'ItemList',
                numberOfItems: products.length,
                itemListElement: products.map((product, index) => ({
                    '@type': 'ListItem',
                    position: index + 1,
                    url: absoluteUrl(productPath(product)),
                })),
            }
            : undefined,
    };
}

/** One JSON-LD document from several nodes (undefined entries skipped). */
export function jsonLdGraph(nodes) {
    const graph = nodes.filter(Boolean);
    if (!graph.length) return null;
    return { '@context': 'https://schema.org', '@graph': graph };
}

const toIsoDate = (value) => {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date.toISOString() : undefined;
};

/** JSON for a <script> tag: "<" escaped so a text containing "</script>" cannot close it. */
export const serializeJsonLd = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

// ---------------------------------------------------------------------------------------------------------
// <head> tags as HTML, for index.html (vite.config.js) and the prerendered pages.

/**
 * `path: null` leaves out the canonical and og:url: index.html is served for every URL that has no
 * prerendered file (a product added since the last prerender run, the cart...), and a canonical pointing
 * to the home page would tell Google that page is a copy of the home page.
 */
export function renderHeadTags({
    title,
    description,
    path = '/',
    image = DEFAULT_IMAGE,
    type = 'website',
    lng = 'ar',
    noindex = false,
    pageJsonLd = null,
    siteSettings = {},
}) {
    const url = path == null ? null : absoluteUrl(path);
    const tags = [
        `<title>${escapeHtml(title)}</title>`,
        `<meta name="description" content="${escapeHtml(description)}" />`,
        noindex ? '<meta name="robots" content="noindex, follow" />' : null,
        url && !noindex ? `<link rel="canonical" href="${escapeHtml(url)}" />` : null,
        `<meta property="og:type" content="${escapeHtml(type)}" />`,
        `<meta property="og:site_name" content="Volta" />`,
        `<meta property="og:locale" content="${OG_LOCALES[lng] ?? OG_LOCALES.ar}" />`,
        url ? `<meta property="og:url" content="${escapeHtml(url)}" />` : null,
        `<meta property="og:title" content="${escapeHtml(title)}" />`,
        `<meta property="og:description" content="${escapeHtml(description)}" />`,
        `<meta property="og:image" content="${escapeHtml(image)}" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<script type="application/ld+json" id="${SITE_JSONLD_ID}">${serializeJsonLd(siteJsonLd(siteSettings))}</script>`,
    ];

    if (pageJsonLd) {
        tags.push(`<script type="application/ld+json" id="${PAGE_JSONLD_ID}">${serializeJsonLd(pageJsonLd)}</script>`);
    }

    return tags.filter(Boolean).join('\n    ');
}

const SEO_BLOCK = /<!--seo:start-->[\s\S]*?<!--seo:end-->/;

/** Replaces the generated block of index.html (see the comment there). Throws when the markers are missing. */
export function replaceHeadBlock(html, tags) {
    if (!SEO_BLOCK.test(html)) throw new Error('index.html has no <!--seo:start--><!--seo:end--> block');
    return html.replace(SEO_BLOCK, () => `<!--seo:start-->\n    ${tags}\n    <!--seo:end-->`);
}
