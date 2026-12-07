// The small text format blog posts and product descriptions are written in (see the hint under the
// description fields in the admin). Pure, no imports: the React renderer (components/common/RichText.jsx)
// and the prerender script (scripts/seo) both render from the same parse, so the static HTML crawlers
// read and the page visitors see never disagree.
//
//   ## Heading            -> h2 (### and deeper -> h3; the page title is the h1)
//   - item / * item / 1.  -> list
//   **bold**              -> strong
//   [text](/product/12)   -> link (relative paths, http(s), mailto:, tel: only)
//   blank line            -> new paragraph; a single newline stays a line break

const HEADING = /^\s*(#{1,6})\s*(.+?)\s*#*\s*$/;
const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Parses the text into blocks: heading {level, inline}, paragraph {lines: inline[]}, list {ordered, items: inline[]}. */
export function parseRichText(text) {
    const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let paragraph = null;
    let list = null;

    const close = () => {
        paragraph = null;
        list = null;
    };

    for (const line of lines) {
        if (!line.trim()) {
            close();
            continue;
        }

        const heading = HEADING.exec(line);
        if (heading) {
            close();
            blocks.push({ type: 'heading', level: heading[1].length <= 2 ? 2 : 3, inline: parseInline(heading[2]) });
            continue;
        }

        const bullet = BULLET.exec(line);
        const numbered = bullet ? null : NUMBERED.exec(line);
        if (bullet || numbered) {
            const ordered = Boolean(numbered);
            if (!list || list.ordered !== ordered) {
                paragraph = null;
                list = { type: 'list', ordered, items: [] };
                blocks.push(list);
            }
            list.items.push(parseInline((bullet || numbered)[1]));
            continue;
        }

        if (!paragraph) {
            list = null;
            paragraph = { type: 'paragraph', lines: [] };
            blocks.push(paragraph);
        }
        paragraph.lines.push(parseInline(line.trim()));
    }

    return blocks;
}

/** Inline nodes: text {value}, strong {children}, link {href, children}. */
export function parseInline(text) {
    const nodes = [];
    let last = 0;

    for (const match of String(text).matchAll(INLINE)) {
        if (match.index > last) nodes.push({ type: 'text', value: text.slice(last, match.index) });

        if (match[1] !== undefined) {
            nodes.push({ type: 'strong', children: parseInline(match[1]) });
        } else {
            const href = safeHref(match[3]);
            nodes.push(href
                ? { type: 'link', href, children: parseInline(match[2]) }
                : { type: 'text', value: match[2] });
        }
        last = match.index + match[0].length;
    }

    if (last < text.length) nodes.push({ type: 'text', value: text.slice(last) });
    return nodes;
}

const SITE_HOST = /^https?:\/\/(www\.)?volta-eg\.com(?=\/|$)/i;

/** Links on our own site become paths (so the app routes them), others must be http(s), mailto or tel. */
export function safeHref(href) {
    const value = String(href || '').trim();
    if (SITE_HOST.test(value)) return value.replace(SITE_HOST, '') || '/';
    if (value.startsWith('/') && !value.startsWith('//')) return value;
    if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
    return null;
}

export const isInternalHref = (href) => href.startsWith('/');

const inlineToPlain = (nodes) =>
    nodes.map((node) => (node.type === 'text' ? node.value : inlineToPlain(node.children))).join('');

/** The text without any formatting, blocks separated by a space. */
export function richTextToPlain(text) {
    return parseRichText(text)
        .map((block) => {
            if (block.type === 'heading') return inlineToPlain(block.inline);
            if (block.type === 'list') return block.items.map(inlineToPlain).join(' ');
            return block.lines.map(inlineToPlain).join(' ');
        })
        .join(' ')
        .replace(/\*\*|__|`/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

export const escapeHtml = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const inlineToHtml = (nodes) =>
    nodes
        .map((node) => {
            if (node.type === 'text') return escapeHtml(node.value);
            if (node.type === 'strong') return `<strong>${inlineToHtml(node.children)}</strong>`;
            return `<a href="${escapeHtml(node.href)}">${inlineToHtml(node.children)}</a>`;
        })
        .join('');

/** Static HTML of the text, for the prerendered pages. Everything is escaped. baseLevel as in RichText.jsx. */
export function richTextToHtml(text, { baseLevel = 2 } = {}) {
    return parseRichText(text)
        .map((block) => {
            if (block.type === 'heading') {
                const level = Math.min(block.level - 2 + baseLevel, 6);
                return `<h${level}>${inlineToHtml(block.inline)}</h${level}>`;
            }
            if (block.type === 'list') {
                const tag = block.ordered ? 'ol' : 'ul';
                return `<${tag}>${block.items.map((item) => `<li>${inlineToHtml(item)}</li>`).join('')}</${tag}>`;
            }
            return `<p>${block.lines.map(inlineToHtml).join('<br>')}</p>`;
        })
        .join('\n');
}
