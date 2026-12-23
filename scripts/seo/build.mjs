// Writes, from the live API:
//
//   <out>/sitemap.xml   every indexable URL with the date it last changed
//   <out>/_seo/...      a ready-made copy of index.html for every product, category, article and static
//                       page: its own title, description, canonical, Open Graph tags and structured data in
//                       <head>, and the page's content as plain HTML inside #root for crawlers that do not
//                       run JavaScript (Facebook/WhatsApp previews, Bing, AI crawlers). Apache serves these
//                       files in place of index.html (docs/SERVER-RUNBOOK.md, step 5). Visitors never see
//                       the static content: the "js" class hides it and React replaces it.
//
// `npm run build` runs it right after `vite build` (which writes dist/index.html), so every build ships a
// sitemap made from the live API: every product, category and article, each with its own `updated_at` as
// <lastmod>. There is deliberately no committed sitemap in public/: Vite would copy it into dist/ on every
// build, and a frozen list is exactly how new articles went missing.
//
//   node scripts/seo/build.mjs                 sitemap + pages into dist/
//   node scripts/seo/build.mjs --out <dir>     another output directory (needs <dir>/index.html)
//   node scripts/seo/build.mjs --sitemap-only --out <dir>
//                                              only the sitemap (no index.html needed)
//
// The server also runs it hourly from cron (scripts/volta-seo.cron), so products and articles added in the
// admin show up within the hour without a deploy. The API URLs come from the environment or
// .env.production / .env, same as the build.
//
// If the API cannot be read nothing is changed and the script exits non-zero: an outage must never
// publish an empty sitemap or delete the pages. Pages are written to a temporary directory and swapped in
// at the end, so a half-written set is never served.

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pickTranslation } from '../../src/lib/translations.js';
import { escapeHtml, richTextToHtml } from '../../src/lib/richText.js';
import { contactInfo } from '../../src/lib/contact.js';
import {
    BRAND,
    DEFAULT_IMAGE,
    absoluteUrl,
    articleJsonLd,
    breadcrumbJsonLd,
    categoryPath,
    collectionJsonLd,
    imageUrl,
    jsonLdGraph,
    pageTitle,
    postPath,
    productJsonLd,
    productPath,
    recordSeo,
    renderHeadTags,
    replaceHeadBlock,
    shortName,
    splitProductName,
    toMetaDescription,
} from '../../src/lib/seo.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ar = JSON.parse(readFileSync(join(root, 'src/locales/ar.json'), 'utf8'));
const LNG = 'ar';

// ---------------------------------------------------------------------------------------------------------
// Options and environment

const args = process.argv.slice(2);
const option = (name) => {
    const index = args.indexOf(name);
    return index === -1 ? null : args[index + 1];
};
const outDir = resolve(root, option('--out') ?? 'dist');
const sitemapOnly = args.includes('--sitemap-only');

/** process.env first, then .env.production, then .env (the files Vite reads for a build). */
function loadEnv() {
    const env = {};
    for (const file of ['.env', '.env.production']) {
        const path = join(root, file);
        if (!existsSync(path)) continue;
        for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
            const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
            if (match) env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
        }
    }
    return { ...env, ...process.env };
}

const env = loadEnv();
const API = (env.VITE_API_URL || 'https://api.volta-eg.com/api').replace(/\/+$/, '');
const IMAGES = (env.VITE_IMAGES_URL || 'https://api.volta-eg.com/storage').replace(/\/+$/, '');

// ---------------------------------------------------------------------------------------------------------
// API

/** GET with up to 3 tries: a dropped connection should not cost a whole run. A 4xx is not retried. */
async function getJson(path, attempt = 1) {
    try {
        const response = await fetch(`${API}${path}`, {
            headers: { Accept: 'application/json', 'Accept-Language': LNG },
            signal: AbortSignal.timeout(30_000),
        });
        if (response.status >= 400 && response.status < 500) {
            throw Object.assign(new Error(`${response.status} ${response.statusText} for ${API}${path}`), { final: true });
        }
        if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${API}${path}`);
        return await response.json();
    } catch (error) {
        if (error.final || attempt >= 3) throw error;
        await new Promise((done) => setTimeout(done, 1000 * attempt));
        return getJson(path, attempt + 1);
    }
}

const listOf = (payload, key) => {
    const data = payload?.data;
    if (Array.isArray(data)) return data;
    return data?.[key] ?? data?.items ?? [];
};

/** Every page of a paginated list. */
async function fetchAll(path, key) {
    const all = [];
    for (let page = 1; page < 100; page += 1) {
        const separator = path.includes('?') ? '&' : '?';
        const payload = await getJson(`${path}${separator}page=${page}&limit=100`);
        all.push(...listOf(payload, key));
        if (page >= (payload?.data?.pagination?.total_pages ?? 1)) break;
    }
    return all;
}

async function fetchData() {
    const [products, categories, posts, settings, about] = await Promise.all([
        fetchAll('/products', 'items'),
        getJson('/categories').then((payload) => listOf(payload, 'items')),
        fetchAll('/posts', 'posts'),
        getJson('/settings').then((payload) => payload?.data ?? payload).catch(() => ({})),
        // The About page as written in the admin ({ image, content }); the page still renders without it.
        getJson('/about').then((payload) => payload?.data ?? {}).catch(() => ({})),
    ]);

    // Membership comes from the same query the category page runs, so the two always agree.
    const byCategory = new Map();
    await Promise.all(categories.map(async (category) => {
        const items = await fetchAll(`/products?category=${category.id}`, 'items');
        byCategory.set(String(category.id), items.map((item) => String(item.id)));
    }));

    const categoryOf = new Map();
    for (const category of categories) {
        for (const productId of byCategory.get(String(category.id)) ?? []) categoryOf.set(productId, category);
    }

    return { products, categories, posts, settings, about, byCategory, categoryOf };
}

// ---------------------------------------------------------------------------------------------------------
// HTML of the static copy

const t = (key, values = {}) =>
    String(key.split('.').reduce((node, part) => node?.[part], ar) ?? key)
        .replace(/\{\{(\w+)\}\}/g, (_, name) => values[name] ?? '');

const link = (path, text) => `<a href="${escapeHtml(path)}">${escapeHtml(text)}</a>`;
const price = (value) => (value == null ? '' : `${Number(value).toLocaleString('ar-EG')} ${t('common.currency')}`);
const date = (value) => {
    const parsed = value ? new Date(value) : null;
    return parsed && !Number.isNaN(parsed.getTime())
        ? new Intl.DateTimeFormat('ar-EG', { dateStyle: 'long' }).format(parsed)
        : '';
};

function breadcrumbHtml(items) {
    return `<nav aria-label="${escapeHtml(t('product.breadcrumb'))}"><ol>${items
        .map((item, index) => `<li>${index === items.length - 1 ? escapeHtml(item.name) : link(item.path, item.name)}</li>`)
        .join('')}</ol></nav>`;
}

function productListHtml(products) {
    if (!products.length) return '';
    return `<ul>${products
        .map((product) => `<li>${link(productPath(product), shortName(pickTranslation(product, 'name', LNG)))} - ${escapeHtml(price(product.final_price ?? product.price))}</li>`)
        .join('')}</ul>`;
}

function layout(main, { categories, settings }) {
    const contact = contactInfo(settings);
    const nav = [
        link('/', t('header.home')),
        link('/products', t('header.products')),
        ...categories.map((category) => link(categoryPath(category), pickTranslation(category, 'name', LNG))),
        link('/blog', t('header.blog')),
        link('/about-us', t('about_us.title')),
        link('/become-distributor', t('distributor.page_title')),
    ];

    return `<div class="seo-fallback">
<header><a href="/">${escapeHtml(BRAND.ar)}</a><nav><ul>${nav.map((item) => `<li>${item}</li>`).join('')}</ul></nav></header>
<main>${main}</main>
<footer><p>${escapeHtml(t('seo.default_description'))}</p><p>${link(contact.phoneHref, contact.phone)} - ${link(contact.whatsappHref, t('footer.contact_us'))} - ${link(contact.emailHref, contact.email)}</p></footer>
</div>`;
}

// ---------------------------------------------------------------------------------------------------------
// Pages

function buildPages(data) {
    const { products, categories, posts, settings, about, byCategory, categoryOf } = data;
    const productsById = new Map(products.map((product) => [String(product.id), product]));
    // The newest updated_at among items, compared as times (the API mixes "…Z" and "…+00:00" forms).
    const latest = (items) => items
        .map((item) => item.updated_at)
        .filter((value) => toLastmod(value))
        .sort((a, b) => new Date(a) - new Date(b))
        .at(-1);
    const home = { name: t('header.home'), path: '/' };
    const pages = [];

    const staticPage = (path, titleKey, descriptionKey, extra = {}) => ({
        path,
        title: path === '/' ? t(titleKey) : pageTitle(t(titleKey), LNG),
        description: toMetaDescription(t(descriptionKey)),
        main: extra.main ?? `<h1>${escapeHtml(t(titleKey))}</h1><p>${escapeHtml(t(descriptionKey))}</p>`,
        ...extra,
    });

    const recentPosts = posts.slice(0, 6);
    pages.push(staticPage('/', 'seo.home_title', 'seo.home_description', {
        lastmod: latest([...products, ...posts]),
        changefreq: 'daily',
        priority: '1.0',
        main: `<h1>${escapeHtml(t('seo.home_heading'))}</h1><p>${escapeHtml(t('seo.home_description'))}</p>
<h2>${escapeHtml(t('home.features.categories'))}</h2><ul>${categories.map((category) => `<li>${link(categoryPath(category), pickTranslation(category, 'name', LNG))}</li>`).join('')}</ul>
<h2>${escapeHtml(t('header.products'))}</h2>${productListHtml(products)}
<h2>${escapeHtml(t('header.blog'))}</h2><ul>${recentPosts.map((post) => `<li>${link(postPath(post), pickTranslation(post, 'title', LNG))}</li>`).join('')}</ul>`,
    }));

    pages.push(staticPage('/products', 'products_page.all_products', 'seo.products_description', {
        lastmod: latest(products),
        changefreq: 'daily',
        priority: '0.9',
        pageJsonLd: jsonLdGraph([
            collectionJsonLd({ name: t('products_page.all_products'), path: '/products', products }),
            breadcrumbJsonLd([home, { name: t('header.products'), path: '/products' }]),
        ]),
        main: `${breadcrumbHtml([home, { name: t('products_page.all_products') }])}<h1>${escapeHtml(t('products_page.all_products'))}</h1><p>${escapeHtml(t('seo.products_description'))}</p>${productListHtml(products)}`,
    }));

    pages.push(staticPage('/blog', 'header.blog', 'seo.blog_description', {
        lastmod: latest(posts),
        changefreq: 'weekly',
        priority: '0.7',
        pageJsonLd: jsonLdGraph([breadcrumbJsonLd([home, { name: t('footer.blog'), path: '/blog' }])]),
        main: `${breadcrumbHtml([home, { name: t('footer.blog') }])}<h1>${escapeHtml(t('header.blog'))}</h1>
<ul>${posts.map((post) => `<li><h2>${link(postPath(post), pickTranslation(post, 'title', LNG))}</h2><p>${escapeHtml(toMetaDescription(pickTranslation(post, 'description', LNG), 220))}</p></li>`).join('')}</ul>`,
    }));

    pages.push(staticPage('/about-us', 'about_us.title', 'seo.about_description', {
        priority: '0.6',
        ...(about?.content ? { main: `<h1>${escapeHtml(t('about_us.title'))}</h1>\n${richTextToHtml(about.content)}` } : {}),
    }));
    pages.push(staticPage('/vision', 'vision_page.title', 'seo.vision_description', { priority: '0.5' }));
    pages.push(staticPage('/become-distributor', 'distributor.page_title', 'distributor.seo_description', { priority: '0.6' }));
    pages.push(staticPage('/return-policy', 'return_policy.title', 'seo.default_description', { priority: '0.3' }));
    pages.push(staticPage('/shipping-policy', 'shipping_policy.title', 'seo.default_description', { priority: '0.3' }));
    pages.push(staticPage('/privacy-policy', 'privacy_policy.title', 'seo.default_description', { priority: '0.3' }));

    for (const category of categories) {
        const path = categoryPath(category);
        const name = pickTranslation(category, 'name', LNG);
        const description = pickTranslation(category, 'description', LNG);
        const seo = recordSeo(category, LNG);
        const items = (byCategory.get(String(category.id)) ?? []).map((id) => productsById.get(id)).filter(Boolean);

        pages.push({
            path,
            aliases: [`/category/${category.id}`],
            title: pageTitle(seo.title, LNG),
            description: seo.description || toMetaDescription(t('seo.category_description', { name })),
            image: category.image ? imageUrl(IMAGES, category.image) : undefined,
            lastmod: latest([category, ...items]),
            changefreq: 'weekly',
            priority: '0.8',
            pageJsonLd: jsonLdGraph([
                collectionJsonLd({ name, description: seo.description, path, products: items }),
                breadcrumbJsonLd([home, { name: t('header.products'), path: '/products' }, { name, path }]),
            ]),
            main: `${breadcrumbHtml([home, { name: t('products_page.all_products'), path: '/products' }, { name }])}
<h1>${escapeHtml(name)}</h1>${description ? richTextToHtml(description) : ''}${productListHtml(items)}`,
        });
    }

    for (const product of products) {
        const path = productPath(product);
        const category = categoryOf.get(String(product.id)) ?? product.category ?? null;
        const name = pickTranslation(product, 'name', LNG);
        const { title: heading, details } = splitProductName(name);
        const seo = recordSeo(product, LNG);
        const description = pickTranslation(product, 'description', LNG);
        const related = category
            ? (byCategory.get(String(category.id)) ?? []).filter((id) => id !== String(product.id)).map((id) => productsById.get(id)).filter(Boolean).slice(0, 8)
            : [];
        const trail = [
            home,
            { name: t('header.products'), path: '/products' },
            ...(category ? [{ name: pickTranslation(category, 'name', LNG), path: categoryPath(category) }] : []),
            { name: shortName(name), path },
        ];
        const features = (product.features ?? []).map((feature) => pickTranslation(feature, 'name', LNG)).filter(Boolean);

        pages.push({
            path,
            aliases: [`/product/${product.id}`],
            title: pageTitle(seo.title, LNG),
            description: seo.description,
            image: product.image ? imageUrl(IMAGES, product.image) : undefined,
            type: 'product',
            lastmod: product.updated_at,
            changefreq: 'weekly',
            priority: '0.8',
            pageJsonLd: jsonLdGraph([productJsonLd(product, { lng: LNG, imagesUrl: IMAGES, category }), breadcrumbJsonLd(trail)]),
            main: `${breadcrumbHtml(trail)}
<h1>${escapeHtml(heading)}</h1>${details.length ? `<ul>${details.map((detail) => `<li>${escapeHtml(detail)}</li>`).join('')}</ul>` : ''}
${product.image ? `<img src="${escapeHtml(imageUrl(IMAGES, product.image))}" alt="${escapeHtml(heading)}">` : ''}
<p>${escapeHtml(price(product.final_price ?? product.price))}</p>
<h2>${escapeHtml(t('product.description'))}</h2>${description ? richTextToHtml(description, { baseLevel: 3 }) : ''}
${features.length ? `<h2>${escapeHtml(t('product.features_title'))}</h2><ul>${features.map((feature) => `<li>${escapeHtml(feature)}</li>`).join('')}</ul>` : ''}
${related.length ? `<h2>${escapeHtml(t('product.related_products'))}</h2>${productListHtml(related)}` : ''}`,
        });
    }

    for (const post of posts) {
        const path = postPath(post);
        const title = pickTranslation(post, 'title', LNG);
        const seo = recordSeo(post, LNG, { nameField: 'title' });
        const others = posts.filter((other) => other.id !== post.id).slice(0, 3);
        const trail = [home, { name: t('footer.blog'), path: '/blog' }, { name: shortName(title, 110), path }];
        const published = date(post.created_at);

        pages.push({
            path,
            aliases: [`/blog/${post.id}`],
            title: pageTitle(seo.title, LNG),
            description: seo.description,
            image: post.image ? imageUrl(IMAGES, post.image) : undefined,
            type: 'article',
            lastmod: post.updated_at,
            changefreq: 'monthly',
            priority: '0.7',
            pageJsonLd: jsonLdGraph([articleJsonLd(post, { lng: LNG, imagesUrl: IMAGES }), breadcrumbJsonLd(trail)]),
            main: `${breadcrumbHtml(trail)}<article><h1>${escapeHtml(title)}</h1>
${published ? `<p><time datetime="${escapeHtml(post.created_at)}">${escapeHtml(t('blog.published_on', { date: published }))}</time></p>` : ''}
${post.image ? `<img src="${escapeHtml(imageUrl(IMAGES, post.image))}" alt="${escapeHtml(title)}">` : ''}
${richTextToHtml(pickTranslation(post, 'description', LNG))}</article>
${others.length ? `<h2>${escapeHtml(t('blog.more_posts'))}</h2><ul>${others.map((other) => `<li>${link(postPath(other), pickTranslation(other, 'title', LNG))}</li>`).join('')}</ul>` : ''}`,
        });
    }

    return { pages, settings, categories };
}

// ---------------------------------------------------------------------------------------------------------
// Output

/** <lastmod> in W3C datetime form, to the second (UTC): "2026-12-23T16:09:45+00:00". Null when unknown. */
const toLastmod = (value) => {
    const parsed = value ? new Date(value) : null;
    return parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().replace(/\.\d{3}Z$/, '+00:00') : null;
};

function sitemapXml(pages) {
    const entries = pages.map((page) => [
        '  <url>',
        `    <loc>${escapeHtml(absoluteUrl(page.path))}</loc>`,
        toLastmod(page.lastmod) ? `    <lastmod>${toLastmod(page.lastmod)}</lastmod>` : null,
        page.changefreq ? `    <changefreq>${page.changefreq}</changefreq>` : null,
        page.priority ? `    <priority>${page.priority}</priority>` : null,
        '  </url>',
    ].filter(Boolean).join('\n'));

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
}

/** "/" -> "index.html", "/product/12-x" -> "product/12-x.html" */
const fileFor = (path) => (path === '/' ? 'index.html' : `${path.replace(/^\/+/, '')}.html`);

const ROOT_ELEMENT = '<div id="root"></div>';

function renderPage(shell, page, { settings, categories }) {
    const head = renderHeadTags({
        title: page.title,
        description: page.description,
        path: page.path,
        image: page.image ?? DEFAULT_IMAGE,
        type: page.type ?? 'website',
        lng: LNG,
        pageJsonLd: page.pageJsonLd ?? null,
        siteSettings: settings,
    });

    return replaceHeadBlock(shell, head)
        .replace(ROOT_ELEMENT, () => `<div id="root">${layout(page.main, { categories, settings })}</div>`);
}

async function main() {
    // Everything is read and checked before anything is written.
    const shellPath = join(outDir, 'index.html');
    let shell = null;
    if (!sitemapOnly) {
        if (!existsSync(shellPath)) throw new Error(`${shellPath} not found: run \`npx vite build\` first`);
        shell = readFileSync(shellPath, 'utf8');
        if (!shell.includes(ROOT_ELEMENT)) throw new Error(`${shellPath} has no empty ${ROOT_ELEMENT}`);
    }

    const data = await fetchData();
    if (!data.products.length || !data.categories.length) {
        throw new Error(`the API returned ${data.products.length} products and ${data.categories.length} categories; refusing to publish that`);
    }

    const { pages, settings, categories } = buildPages(data);
    const rendered = sitemapOnly ? [] : pages.map((page) => ({ page, html: renderPage(shell, page, { settings, categories }) }));

    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'sitemap.xml'), sitemapXml(pages), 'utf8');
    console.log(`sitemap: ${pages.length} URLs -> ${join(outDir, 'sitemap.xml')}`);
    if (sitemapOnly) return;

    const target = join(outDir, '_seo');
    const temp = join(outDir, '_seo.tmp');
    rmSync(temp, { recursive: true, force: true });

    let files = 0;
    for (const { page, html } of rendered) {
        // Old URLs (/product/12) get the same file: its canonical points to the current URL.
        for (const path of new Set([page.path, ...(page.aliases ?? [])])) {
            const file = join(temp, fileFor(path));
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(file, html, 'utf8');
            files += 1;
        }
    }

    rmSync(target, { recursive: true, force: true });
    renameSync(temp, target);
    console.log(`pages: ${pages.length} (${files} files including old-URL aliases) -> ${target}`);
    console.log(`  ${data.products.length} products, ${data.categories.length} categories, ${data.posts.length} posts, from ${API}`);
}

main().catch((error) => {
    console.error('SEO build failed:', error.message);
    console.error('  nothing written: existing sitemap and pages left as they were (right after `vite build` there are none yet)');
    process.exit(1);
});
