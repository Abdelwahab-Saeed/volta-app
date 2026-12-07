import { useState, useEffect } from 'react';
import { useParams, Link, useLocation, useNavigate } from 'react-router-dom';
import { getPost, getPosts } from '@/api/posts.api';
import { useTranslation } from 'react-i18next';
import { useLocalize } from '@/lib/localize';
import { Loader2, ArrowLeft, Square, CalendarDays } from 'lucide-react';
import useSeo from '@/hooks/useSeo';
import RichText from '@/components/common/RichText';
import SafeImage from '@/components/common/SafeImage';
import {
    articleJsonLd,
    breadcrumbJsonLd,
    idFromParam,
    imageUrl,
    jsonLdGraph,
    postPath,
    recordSeo,
    shortName,
    toPlainText,
} from '@/lib/seo';

const IMAGES_URL = import.meta.env.VITE_IMAGES_URL;

export default function PostDetails() {
    const { id: param } = useParams();
    const id = idFromParam(param);
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const tr = useLocalize();
    const lng = i18n.language === 'en' ? 'en' : 'ar';
    const [otherPosts, setOtherPosts] = useState([]);
    // The answer for one id: { id, post } or { id, failure: 'not_found' | 'error' }. Loading is simply
    // "no answer for this id yet", so a page never shows the previous post or a premature "not found".
    const [result, setResult] = useState({ id: null });

    useEffect(() => {
        if (!id) return undefined;

        let cancelled = false;
        getPost(id)
            .then((response) => {
                const fetchedData = response.data.data || response.data;
                // Support both {data: {post: {...}}} and {data: {...}}
                if (!cancelled) setResult({ id, post: fetchedData.post || fetchedData });
            })
            .catch((err) => {
                console.error('Error fetching post details:', err);
                if (!cancelled) setResult({ id, failure: err?.response?.status === 404 ? 'not_found' : 'error' });
            });

        return () => { cancelled = true; };
    }, [id]);

    const loading = Boolean(id) && result.id !== id;
    const post = !loading && id ? result.post ?? null : null;
    const error = !id || result.failure === 'not_found'
        ? t('blog.post_not_found')
        : (result.failure ? t('common.error') : null);

    // Other articles at the end of this one: links between related pages help readers and search engines.
    useEffect(() => {
        let cancelled = false;
        getPosts({ limit: 4 })
            .then((response) => {
                const data = response.data.data || response.data;
                if (!cancelled) setOtherPosts((data.posts || []).filter((other) => String(other.id) !== String(id)).slice(0, 3));
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [id]);

    // Old links (/blog/2) and links with an outdated slug move to the canonical URL.
    const canonicalPath = post ? postPath(post) : null;
    useEffect(() => {
        // Marked so the pixel does not count the move as a second page view.
        if (canonicalPath && pathname !== canonicalPath) navigate(canonicalPath, { replace: true, state: { canonicalRedirect: true } });
    }, [canonicalPath, pathname, navigate]);

    const seo = post ? recordSeo(post, lng, { nameField: 'title' }) : null;
    const title = tr(post, 'title');
    useSeo({
        ready: !loading,
        title: seo?.title || t('blog.post_not_found'),
        description: seo?.description,
        image: post?.image ? imageUrl(IMAGES_URL, post.image) : undefined,
        type: 'article',
        canonical: canonicalPath ?? undefined,
        noindex: !post,
        jsonLd: post
            ? jsonLdGraph([
                articleJsonLd(post, { lng, imagesUrl: IMAGES_URL }),
                breadcrumbJsonLd([
                    { name: t('header.home'), path: '/' },
                    { name: t('footer.blog'), path: '/blog' },
                    { name: shortName(title, 110), path: canonicalPath },
                ]),
            ])
            : null,
    });

    if (loading) {
        return (
            <div className="flex justify-center items-center py-40">
                <Loader2 className="w-12 h-12 text-primary animate-spin" />
            </div>
        );
    }

    if (error || !post) {
        return (
            <div className="text-center py-40 px-4">
                <p className="text-red-500 text-lg mb-6">{error || t('blog.post_not_found')}</p>
                <Link
                    to="/blog"
                    className="inline-flex items-center text-primary font-semibold hover:underline"
                >
                    <ArrowLeft size={20} className="me-2 rtl:rotate-180" />
                    {t('blog.back_to_blog')}
                </Link>
            </div>
        );
    }

    const published = formatDate(post.created_at, lng);

    return (
        <>
            <div className="bg-light-background px-4 md:px-10 lg:px-40 py-8">
                <nav aria-label={t('product.breadcrumb')} className="flex flex-wrap gap-2 items-center text-primary text-sm md:text-base">
                    <Link to="/" className="hover:underline">{t('header.home')}</Link>
                    <Square fill='true' size={8} />
                    <Link to="/blog" className="hover:underline">{t('footer.blog')}</Link>
                    <Square fill='true' size={8} />
                    <span className="text-slate-500 truncate max-w-50 md:max-w-md" aria-current="page">{title}</span>
                </nav>
            </div>

            <article className="max-w-4xl mx-auto px-4 py-10 md:py-12">
                <header className="mb-8">
                    <h1 className="text-3xl md:text-4xl font-bold text-slate-900 leading-tight">
                        {title}
                    </h1>
                    {published && (
                        <p className="mt-4 flex items-center gap-2 text-sm text-slate-500">
                            <CalendarDays size={16} aria-hidden="true" />
                            <time dateTime={post.created_at}>{t('blog.published_on', { date: published })}</time>
                        </p>
                    )}
                </header>

                {post.image && (
                    <div className="rounded-3xl overflow-hidden shadow-lg border border-slate-100 mb-10">
                        <SafeImage
                            src={imageUrl(IMAGES_URL, post.image)}
                            alt={title}
                            loading="eager"
                            fetchPriority="high"
                            className="w-full h-auto object-cover max-h-150"
                        />
                    </div>
                )}

                <RichText text={tr(post, 'description')} className="text-slate-700 leading-relaxed text-lg" />

                <div className="mt-12 pt-8 border-t border-slate-100">
                    <Link
                        to="/blog"
                        className="inline-flex items-center text-secondary font-semibold hover:text-primary transition-colors"
                    >
                        <ArrowLeft size={20} className="me-2 rtl:rotate-180" />
                        {t('blog.back_to_blog')}
                    </Link>
                </div>
            </article>

            {otherPosts.length > 0 && (
                <section aria-labelledby="more-posts" className="bg-light-background px-4 md:px-10 lg:px-40 py-12">
                    <h2 id="more-posts" className="text-2xl font-bold text-primary mb-6">{t('blog.more_posts')}</h2>
                    <ul className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {otherPosts.map((other) => (
                            <li key={other.id} className="bg-white rounded-2xl border border-slate-100 p-6 hover:shadow-md transition-shadow">
                                <Link to={postPath(other)} className="block">
                                    <h3 className="font-bold text-slate-800 leading-snug line-clamp-2 hover:text-secondary">{tr(other, 'title')}</h3>
                                    <p className="mt-2 text-sm text-slate-600 line-clamp-3">{toPlainText(tr(other, 'description'))}</p>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </>
    );
}

function formatDate(value, lng) {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(lng === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'long' }).format(date);
}
