import { Fragment, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { isInternalHref, parseRichText } from '@/lib/richText';

/**
 * Renders a post or product description written in the admin's small text format (see lib/richText.js):
 * headings, lists, bold and links. Built from React elements only, so no HTML from the text is ever
 * injected. Links to our own pages go through the router.
 *
 * baseLevel: the tag of a "##" heading. 2 on a page whose title is the h1; 3 inside a section that
 * already has an h2 (the product description).
 */
export default function RichText({ text, className = '', baseLevel = 2 }) {
    const blocks = useMemo(() => parseRichText(text), [text]);

    return (
        <div className={`space-y-4 ${className}`}>
            {blocks.map((block, index) => {
                if (block.type === 'heading') {
                    const level = Math.min(block.level - 2 + baseLevel, 6);
                    const Heading = `h${level}`;
                    return (
                        <Heading
                            key={index}
                            className={`font-bold text-slate-900 leading-snug pt-2 ${block.level === 2 ? 'text-2xl' : 'text-xl'}`}
                        >
                            <Inline nodes={block.inline} />
                        </Heading>
                    );
                }

                if (block.type === 'list') {
                    const List = block.ordered ? 'ol' : 'ul';
                    return (
                        <List key={index} className={`space-y-2 ps-6 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-secondary`}>
                            {block.items.map((item, itemIndex) => (
                                <li key={itemIndex}><Inline nodes={item} /></li>
                            ))}
                        </List>
                    );
                }

                return (
                    <p key={index}>
                        {block.lines.map((line, lineIndex) => (
                            <Fragment key={lineIndex}>
                                {lineIndex > 0 && <br />}
                                <Inline nodes={line} />
                            </Fragment>
                        ))}
                    </p>
                );
            })}
        </div>
    );
}

function Inline({ nodes }) {
    return nodes.map((node, index) => {
        if (node.type === 'text') return <Fragment key={index}>{node.value}</Fragment>;
        if (node.type === 'strong') return <strong key={index} className="font-bold text-slate-900"><Inline nodes={node.children} /></strong>;

        const linkClass = 'font-semibold text-secondary underline underline-offset-4 hover:text-primary';
        return isInternalHref(node.href)
            ? <Link key={index} to={node.href} className={linkClass}><Inline nodes={node.children} /></Link>
            : <a key={index} href={node.href} className={linkClass} target="_blank" rel="noopener noreferrer"><Inline nodes={node.children} /></a>;
    });
}
