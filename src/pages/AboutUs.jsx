import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Phone, Users } from 'lucide-react';
import useSeo from '@/hooks/useSeo';
import { useContact } from '@/hooks/useContact';
import { getAboutPage } from '@/api/company.api';
import RichText from '@/components/common/RichText';
import SafeImage from '@/components/common/SafeImage';
import { imageUrl } from '@/components/offers/offerUtils';

/**
 * "About us": the image and text come from the admin ("صفحة من نحن"), and the text is shown exactly as
 * written there (headings, lists, bold, links through RichText). The contact card under it reads the
 * phone from the settings.
 */
const AboutUs = () => {
    const { t, i18n } = useTranslation();
    const contact = useContact();
    // Remembers which language the text was fetched in: a language switch shows the loader until the new one arrives.
    const [result, setResult] = useState({ language: null, about: null });
    const loading = result.language !== i18n.language;
    const about = result.about;

    useSeo({
        title: t('about_us.title'),
        description: t('seo.about_description'),
    });

    // The text comes in the current language, so refetch when it changes.
    useEffect(() => {
        let cancelled = false;
        const language = i18n.language;
        getAboutPage()
            .then((res) => { if (!cancelled) setResult({ language, about: res.data?.data ?? null }); })
            .catch(() => { if (!cancelled) setResult({ language, about: null }); });
        return () => { cancelled = true; };
    }, [i18n.language]);

    const image = about?.image ? imageUrl(about.image) : null;
    const content = about?.content?.trim();

    return (
        <div className="bg-gray-50 min-h-screen">
            {/* Hero */}
            <div className="relative overflow-hidden bg-primary text-white pt-14 pb-24 md:pt-20 md:pb-32">
                <div aria-hidden="true" className="absolute -top-24 -end-24 h-72 w-72 rounded-full bg-secondary-on-dark/20 blur-3xl" />
                <div aria-hidden="true" className="absolute -bottom-24 -start-16 h-64 w-64 rounded-full bg-secondary/25 blur-3xl" />
                <div className="relative container mx-auto px-4 text-center">
                    <h1 className="text-4xl md:text-5xl font-black">{t('about_us.title')}</h1>
                    <div className="w-16 h-1 bg-secondary-on-dark mx-auto rounded-full mt-5" />
                </div>
            </div>

            {/* Content written in the admin */}
            <div className="container mx-auto px-4 -mt-14 md:-mt-20 pb-16 relative z-10">
                {loading ? (
                    <div className="max-w-5xl mx-auto bg-white rounded-3xl shadow-xl p-8 md:p-12 space-y-4 animate-pulse" aria-busy="true">
                        <div className="h-7 w-1/2 bg-slate-200 rounded-lg" />
                        {[...Array(6)].map((_, i) => (
                            <div key={i} className={`h-4 bg-slate-100 rounded ${i % 3 === 2 ? 'w-2/3' : 'w-full'}`} />
                        ))}
                    </div>
                ) : (content || image) && (
                    <article className="max-w-5xl mx-auto bg-white rounded-3xl shadow-xl overflow-hidden">
                        <div className={image && content ? 'grid lg:grid-cols-5' : ''}>
                            {image && (
                                <div className={image && content ? 'lg:col-span-2 bg-slate-50' : 'bg-slate-50'}>
                                    <SafeImage
                                        src={image}
                                        alt={t('about_us.title')}
                                        loading="eager"
                                        className={`w-full object-cover ${content ? 'h-64 sm:h-80 lg:h-full lg:max-h-[48rem]' : 'max-h-[32rem]'}`}
                                    />
                                </div>
                            )}
                            {content && (
                                <div className={`p-6 sm:p-8 md:p-12 ${image ? 'lg:col-span-3' : ''}`}>
                                    <RichText text={content} className="text-slate-600 text-base md:text-lg leading-loose" />
                                </div>
                            )}
                        </div>
                    </article>
                )}
            </div>

            {/* Contact */}
            <div className="bg-gray-100 py-16">
                <div className="container mx-auto px-4">
                    <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-xl overflow-hidden flex flex-col md:flex-row">
                        <div className="bg-primary text-white p-10 md:w-1/3 flex flex-col justify-center text-center">
                            <h2 className="text-2xl font-bold mb-4">{t('about_us.contact_us_title')}</h2>
                            <Users size={48} className="mx-auto text-secondary-on-dark" aria-hidden="true" />
                        </div>
                        <div className="p-10 md:w-2/3">
                            <p className="text-gray-700 mb-8 text-lg">{t('about_us.contact_us_text')}</p>
                            <div className="space-y-4">
                                <a href={contact.phoneHref} className="flex items-center gap-4 text-primary font-bold text-xl hover:text-secondary transition-colors">
                                    <Phone className="text-secondary flex-shrink-0" size={24} aria-hidden="true" />
                                    <span>{t('about_us.hotline', { phone: contact.phone })}</span>
                                </a>
                                <div className="flex items-start gap-4 text-gray-700">
                                    <MapPin className="text-secondary flex-shrink-0 mt-1" size={24} aria-hidden="true" />
                                    <span className="leading-relaxed">{t('about_us.address')}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AboutUs;
