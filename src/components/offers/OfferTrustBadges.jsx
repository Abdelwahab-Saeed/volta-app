import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, ChevronLeft, Headset, ShieldCheck, Truck } from 'lucide-react';
import { useContact } from '@/hooks/useContact';

/**
 * The store's promises under the offer's buy button (shipping, warranty, genuine products, support), in the
 * same style as the home page's features strip. Shipping opens the shipping policy and support opens WhatsApp.
 */
export default function OfferTrustBadges() {
    const { t } = useTranslation();
    const contact = useContact();

    const badges = [
        { key: 'shipping', icon: Truck, to: '/shipping-policy' },
        { key: 'warranty', icon: ShieldCheck },
        { key: 'genuine', icon: BadgeCheck },
        { key: 'support', icon: Headset, href: contact.whatsappHref },
    ];

    return (
        <ul aria-label={t('offers.trust.label')} className="grid grid-cols-2 gap-3">
            {badges.map(({ key, icon, to, href }) => {
                const Icon = icon;
                const linked = Boolean(to || href);
                const body = (
                    <>
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary transition-colors group-hover:bg-secondary group-hover:text-white">
                            <Icon aria-hidden="true" className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold leading-snug text-primary">{t(`offers.trust.${key}_title`)}</span>
                            <span className="block text-xs leading-snug text-muted-foreground">{t(`offers.trust.${key}_desc`)}</span>
                        </span>
                        {linked && (
                            <ChevronLeft aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-secondary ltr:rotate-180" />
                        )}
                    </>
                );
                const className = `flex h-full items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4${linked ? ' group transition-colors hover:border-secondary/40' : ''}`;

                return (
                    <li key={key}>
                        {to ? (
                            <Link to={to} className={className}>{body}</Link>
                        ) : href ? (
                            <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{body}</a>
                        ) : (
                            <div className={className}>{body}</div>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
