import React from 'react';
import { Link } from 'react-router-dom';
import WhiteLogo from '../../assets/Logo-04 2.png';
import { Facebook, Mail, MapPin, Instagram, Twitter, Youtube } from 'lucide-react';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { TikTokIcon } from '@/components/icons/BrandIcons';
import { useTranslation } from 'react-i18next';
import SafeImage from '../common/SafeImage';
import { useLocalize } from '@/lib/localize';
import { useContact } from '@/hooks/useContact';

export default function Footer() {
  const { t } = useTranslation();
  const tr = useLocalize();
  const settings = useSettingsStore((state) => state.settings);
  // Also loads the settings (social links and address below come from the same request).
  const contact = useContact();

  return (
    <footer className="text-white">
      {/* Main Footer Content */}
      <div className="bg-primary py-12">
        <div className="container mx-auto px-4 md:px-10 lg:px-20">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 text-start">
            {/* Logo and Description */}
            <div className="flex flex-col items-center sm:items-start text-center sm:text-start">
              <SafeImage src={WhiteLogo} alt={t('a11y.logo_alt')} className="mb-4 w-48 md:w-56" />
              <p className="max-w-xs text-sm md:text-base opacity-90 leading-relaxed">
                {t('footer.description')}
              </p>
              <div className="flex flex-row gap-3 mt-6 flex-wrap">
                {settings.facebook && (
                  <a href={settings.facebook} target="_blank" rel="noreferrer" aria-label="Facebook">
                    <Facebook className="border rounded p-1 cursor-pointer hover:bg-white/10 transition-colors" color="white" size="34" strokeWidth="1.5" />
                  </a>
                )}
                {settings.instagram && (
                  <a href={settings.instagram} target="_blank" rel="noreferrer" aria-label="Instagram">
                    <Instagram className="border rounded p-1 cursor-pointer hover:bg-white/10 transition-colors" color="white" size="34" strokeWidth="1.5" />
                  </a>
                )}
                {settings.twitter && (
                  <a href={settings.twitter} target="_blank" rel="noreferrer" aria-label="Twitter">
                    <Twitter className="border rounded p-1 cursor-pointer hover:bg-white/10 transition-colors" color="white" size="34" strokeWidth="1.5" />
                  </a>
                )}
                {settings.youtube && (
                  <a href={settings.youtube} target="_blank" rel="noreferrer" aria-label="Youtube">
                    <Youtube className="border rounded p-1 cursor-pointer hover:bg-white/10 transition-colors" color="white" size="34" strokeWidth="1.5" />
                  </a>
                )}
                {settings.tiktok && (
                  <a href={settings.tiktok} target="_blank" rel="noreferrer" aria-label="TikTok">
                    <TikTokIcon className="border rounded p-1.5 cursor-pointer hover:bg-white/10 transition-colors text-white" size={34} />
                  </a>
                )}
              </div>
            </div>

            {/* Account Links */}
            <div className="flex flex-col items-center sm:items-start text-center sm:text-start">
              <h4 className="text-lg md:text-xl font-semibold mb-6">{t('footer.my_account')}</h4>
              <ul className="space-y-3 opacity-80">
                <li>
                  <Link to="/orders" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('footer.track_order')}
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('footer.create_account')}
                  </Link>
                </li>
                <li>
                  <Link to="/orders" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('footer.my_orders')}
                  </Link>
                </li>
                <li>
                  <Link to="/wishlist" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('footer.wishlist')}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Information Links */}
            <div className="flex flex-col items-center sm:items-start text-center sm:text-start">
              <h4 className="text-lg md:text-xl font-semibold mb-6">{t('footer.about_volta')}</h4>
              <ul className="space-y-3 opacity-80">
                <li>
                  <Link to="/about-us" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('about_us.title')}
                  </Link>
                </li>
                {/* <li>
                  <Link to="/vision" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('vision_page.title')}
                  </Link>
                </li> */}
                <li>
                  <Link to="/return-policy" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('return_policy.title')}
                  </Link>
                </li>
                <li>
                  <Link to="/shipping-policy" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('shipping_policy.title')}
                  </Link>
                </li>
                <li>
                  <Link to="/privacy-policy" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('footer.privacy_policy')}
                  </Link>
                </li>
                <li>
                  <Link to="/blog" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('footer.blog')}
                  </Link>
                </li>
                <li>
                  <Link to="/become-distributor" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('distributor.nav_link')}
                  </Link>
                </li>
                <li>
                  <a href={contact.whatsappHref} target="_blank" rel="noreferrer" className="hover:underline hover:text-secondary-on-dark transition-colors text-sm md:text-base">
                    {t('footer.contact_us')}
                  </a>
                </li>

              </ul>
            </div>

            {/* Contact Info */}
            <div className="flex flex-col items-center sm:items-start text-center sm:text-start">
              <h4 className="text-lg md:text-xl font-semibold mb-6">{t('footer.contact_us')}</h4>
              <ul className="space-y-4 text-sm md:text-base opacity-90">
                <li>{t('footer.have_questions')}</li>
                <li className="!mt-2">
                  <a
                    href={contact.phoneHref}
                    className="hover:text-secondary-on-dark transition-colors text-xl font-bold block"
                  >
                    <span dir="ltr">{contact.phone}</span>
                  </a>
                </li>
                <li>
                  <a
                    href={contact.emailHref}
                    className="hover:text-secondary-on-dark transition-colors flex items-center justify-center sm:justify-start gap-2"
                  >
                    <Mail size="20" />
                    <span dir="ltr">{contact.email}</span>
                  </a>
                </li>
                <li className="flex items-center justify-center sm:justify-start gap-2 text-center sm:text-start">
                  <MapPin size="20" className="flex-shrink-0" />
                  <span>{tr(settings, 'location') || t('footer.location')}</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-footer */}
      <div className="bg-primary border-t border-white/10 py-4">
        <div className="container mx-auto px-4 text-center">
          <p className="text-sm opacity-70">
            {t('footer.developed_by')} <a href='https://falak-innovation.com/' target='blank' className="hover:underline hover:text-secondary-on-dark transition-colors" >
              Falak Innovation
            </a> © {t('footer.rights_reserved')}
          </p>
        </div>
      </div>
    </footer>
  );
}
