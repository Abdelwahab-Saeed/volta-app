import { useTranslation } from 'react-i18next';
import useSeo from '@/hooks/useSeo';

/**
 * Title (and noindex) for a route whose page sets no SEO tags itself: account, cart, checkout, sign-in,
 * search. Placed next to the page in App.jsx. A page that calls useSeo itself wins, because its effect
 * runs after this one.
 */
export default function PageSeo({ titleKey, descriptionKey, noindex = false }) {
    const { t } = useTranslation();
    useSeo({
        title: t(titleKey),
        description: descriptionKey ? t(descriptionKey) : undefined,
        noindex,
    });
    return null;
}
