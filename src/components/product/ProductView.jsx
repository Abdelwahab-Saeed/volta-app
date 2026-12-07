import React from 'react';
import {
    Minus,
    Plus,
    ShoppingCart,
    Heart,
    ArrowLeftRight,
    Check,
    Loader2,
    Play,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from 'react-i18next';
import { useLocalize } from '@/lib/localize';
import SafeImage from '../common/SafeImage';
import ProductVideo from './ProductVideo';
import { parseVideoUrl } from '@/lib/videoEmbed';
import usePrefersReducedMotion from '@/hooks/usePrefersReducedMotion';
import RichText from '@/components/common/RichText';
import { splitProductName } from '@/lib/seo';

export default function ProductView({
    product,
    quantity,
    setQuantity,
    onAddToCart,
    onBuyNow,
    onToggleWishlist,
    onToggleComparison,
    isInWishlist,
    isInComparison,
    isAdded,
    addingLoading
}) {
    const { t, i18n } = useTranslation();
    const tr = useLocalize();
    const reducedMotion = usePrefersReducedMotion();
    const video = React.useMemo(() => parseVideoUrl(product.preview_url, i18n.language), [product.preview_url, i18n.language]);
    const [selectedImage, setSelectedImage] = React.useState(product.image);
    // final_price is the selling price the API resolved (discount_price is 0, not null, when there is no discount).
    const hasDiscount = product.final_price < product.price;
    const nameParts = splitProductName(tr(product, 'name'));

    React.useEffect(() => {
        setSelectedImage(product.image);
    }, [product.image]);

    const incrementQuantity = () => setQuantity((prev) => prev + 1);
    const decrementQuantity = () => setQuantity((prev) => (prev > 1 ? prev - 1 : 1));

    const allImages = [
        { id: 'main', image: product.image },
        ...(product.extra_images || [])
    ];

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 bg-white p-6 md:p-10 rounded-3xl shadow-sm border border-slate-100">
            {/* Gallery Section */}
            <div className="space-y-6">
                <div className="bg-slate-50 border border-slate-100 rounded-3xl p-10 flex items-center justify-center aspect-square relative group overflow-hidden">
                    <SafeImage
                        src={`${import.meta.env.VITE_IMAGES_URL}/${selectedImage}`}
                        alt={nameParts.title}
                        className="w-full h-full object-contain transition-transform duration-700 group-hover:scale-110"
                    />
                    {hasDiscount && (
                        <div className="absolute top-6 right-6 bg-red-500 text-white px-4 py-1.5 rounded-full font-bold shadow-lg text-lg">
                            {`-${Math.round((1 - (product.final_price / product.price)) * 100)}%`}
                        </div>
                    )}
                    {product.preview_url && (
                        <a
                            {...(video
                                // Embeddable: jump to the player below the thumbnails
                                ? {
                                    href: '#product-video',
                                    onClick: (e) => {
                                        e.preventDefault();
                                        document.getElementById('product-video')?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
                                    },
                                }
                                : { href: product.preview_url, target: '_blank', rel: 'noopener noreferrer' })}
                            className="absolute bottom-6 left-6 bg-white/90 backdrop-blur-sm text-secondary p-3 rounded-full shadow-lg hover:scale-110 transition-transform flex items-center gap-2 group/video"
                        >
                            <Play size={24} fill="currentColor" />
                            <span className="max-w-0 overflow-hidden group-hover/video:max-w-xs transition-all duration-500 font-bold whitespace-nowrap">
                                {t('product.watch_video')}
                            </span>
                        </a>
                    )}
                </div>

                {/* Thumbnails */}
                {allImages.length > 1 && (
                    <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
                        {allImages.map((img, idx) => (
                            <button
                                key={img.id}
                                onClick={() => setSelectedImage(img.image)}
                                aria-label={t('a11y.view_image')}
                                className={`flex-shrink-0 w-20 h-20 rounded-xl border-2 transition-all p-1 bg-white ${selectedImage === img.image
                                    ? 'border-secondary shadow-md scale-105'
                                    : 'border-slate-100 hover:border-slate-200'
                                    }`}
                            >
                                <SafeImage
                                    src={`${import.meta.env.VITE_IMAGES_URL}/${img.image}`}
                                    alt={t('product.image_alt', { name: nameParts.title, index: idx + 1 })}
                                    className="w-full h-full object-contain"
                                />
                            </button>
                        ))}
                    </div>
                )}

                {video && <ProductVideo key={video.embedUrl} video={video} title={tr(product, 'name')} />}
            </div>

            {/* Info Section */}
            <div className="flex flex-col gap-8">
                <div>
                    {/* Names are written "Product | selling point | warranty | English name": the product
                        itself is the heading, the rest are shown as tags under it. */}
                    <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-4 leading-tight">
                        {nameParts.title}
                    </h1>
                    {nameParts.details.length > 0 && (
                        <ul className="flex flex-wrap gap-2 mb-5">
                            {nameParts.details.map((detail) => (
                                <li key={detail} className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600">
                                    {detail}
                                </li>
                            ))}
                        </ul>
                    )}

                    <div className="flex items-center gap-4">
                        <span className="text-4xl font-black text-secondary">
                            <span>{product.final_price?.toLocaleString()} {t('common.currency')}</span>
                        </span>
                        {hasDiscount && (
                            <span className="text-2xl text-slate-300 line-through">
                                <span>{product.price?.toLocaleString()} {t('common.currency')}</span>
                            </span>
                        )}
                    </div>

                    {product.shipping_cost > 0 && (
                        <div className="flex items-center gap-2 text-slate-500 font-medium mt-2">
                            <span className="bg-slate-100 px-2 py-1 rounded text-xs">
                                {t('checkout.shipping_fee')}: {product.shipping_cost} {t('common.currency')}
                            </span>
                        </div>
                    )}
                </div>

                <div className="space-y-4">
                    <h2 className="font-bold text-slate-900 text-lg">{t('product.description')}</h2>
                    {tr(product, 'description')
                        ? <RichText text={tr(product, 'description')} baseLevel={3} className="text-slate-600 leading-relaxed text-lg" />
                        : <p className="text-slate-600 leading-relaxed text-lg">{t('product.no_description')}</p>}
                </div>

                {product.features && product.features.length > 0 && (
                    <div className="space-y-4">
                        <h2 className="font-bold text-slate-900 text-lg">{t('product.features_title')}</h2>
                        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {product.features.map(feature => (
                                <li key={feature.id} className="flex items-center gap-3 text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                    <Check className="h-5 w-5 text-secondary shrink-0" />
                                    <span className="font-medium">{tr(feature, 'name')}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <div className="flex flex-col gap-6 pt-6 border-t border-slate-100">
                    <div className="flex items-center gap-6">
                        <span className="font-bold text-slate-900">{t('product.quantity_label')}:</span>
                        <div className="flex items-center border border-slate-300 rounded-xl h-12 overflow-hidden">
                            <button
                                onClick={incrementQuantity}
                                aria-label={t('a11y.increase_quantity')}
                                className="w-12 h-full flex items-center justify-center hover:bg-slate-50 transition-colors border-l border-slate-300"
                            >
                                <Plus size={18} />
                            </button>
                            <input
                                type="number"
                                value={quantity}
                                onChange={(e) => {
                                    const val = parseInt(e.target.value);
                                    if (val > 0) setQuantity(val);
                                }}
                                className="w-16 text-center font-bold text-lg text-slate-800 focus:outline-none"
                            />
                            <button
                                onClick={decrementQuantity}
                                aria-label={t('a11y.decrease_quantity')}
                                className="w-12 h-full flex items-center justify-center hover:bg-slate-50 transition-colors border-r border-slate-300"
                            >
                                <Minus size={18} />
                            </button>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3">
                        <div className="flex gap-4">
                            <Button
                                onClick={onAddToCart}
                                disabled={addingLoading || isAdded}
                                className={`flex-1 h-14 text-lg font-bold rounded-2xl shadow-lg transition-all transform active:scale-95 ${isAdded
                                    ? "bg-green-500 hover:bg-green-600 text-white shadow-green-100"
                                    : "bg-white border-2 border-[#31A0D3] text-[#31A0D3] hover:bg-blue-50 shadow-blue-50"
                                    }`}
                            >
                                {addingLoading ? (
                                    <Loader2 className="mr-2 h-6 w-6 animate-spin" />
                                ) : isAdded ? (
                                    <div className="flex items-center gap-2">
                                        <Check className="h-6 w-6" />
                                        <span>{t('product.added')}</span>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2">
                                        <ShoppingCart className="h-6 w-6" />
                                        <span>{t('product.add_to_cart')}</span>
                                    </div>
                                )}
                            </Button>

                            <Button
                                onClick={onBuyNow}
                                disabled={addingLoading}
                                className="flex-1 h-14 text-lg font-bold rounded-2xl shadow-lg transition-all transform active:scale-95 bg-gradient-to-r from-[#31A0D3] to-[#2890C2] hover:from-[#2890C2] hover:to-[#1e7ca8] text-white shadow-blue-100"
                            >
                                {addingLoading ? (
                                    <Loader2 className="mr-2 h-6 w-6 animate-spin" />
                                ) : (
                                    <span>{t('product.buy_now')}</span>
                                )}
                            </Button>
                        </div>

                        <div className="flex gap-4 justify-center mt-2">
                            <button
                                onClick={onToggleWishlist}
                                className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${isInWishlist
                                    ? 'text-red-500 bg-red-50'
                                    : 'text-slate-500 hover:text-red-500 hover:bg-red-50'
                                    }`}
                            >
                                <Heart size={20} fill={isInWishlist ? "currentColor" : "none"} />
                                <span className="font-medium">{t('product.wishlist')}</span>
                            </button>
                            <button
                                onClick={onToggleComparison}
                                className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${isInComparison
                                    ? 'text-primary bg-blue-50'
                                    : 'text-slate-500 hover:text-primary hover:bg-blue-50'
                                    }`}
                            >
                                <ArrowLeftRight size={20} />
                                <span className="font-medium">{t('product.compare')}</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
