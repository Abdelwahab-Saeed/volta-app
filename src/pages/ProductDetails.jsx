import { useState, useEffect } from "react";
import { useParams, Link, useLocation } from "react-router-dom";
import {
    ChevronRight,
} from "lucide-react";
import { useCartStore } from "@/stores/useCartStore";
import { useProductStore } from "@/stores/useProductStore";
import { useWishlistStore } from "@/stores/useWishlistStore";
import { useComparisonStore } from "@/stores/useComparisonStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { useLocalize } from "@/lib/localize";
import ProductView from "@/components/product/ProductView";
import SpecialProducts from "@/components/home/SpecialProducts";
import { trackEvent } from '@/lib/pixel';
import useSeo from '@/hooks/useSeo';
import { getProducts } from '@/api/products.api';
import {
    breadcrumbJsonLd,
    categoryPath,
    idFromParam,
    imageUrl,
    jsonLdGraph,
    productJsonLd,
    productPath,
    recordSeo,
    shortName,
} from '@/lib/seo';

const IMAGES_URL = import.meta.env.VITE_IMAGES_URL;

export default function ProductDetails() {
    const { id: param } = useParams();
    const id = idFromParam(param);
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const lng = i18n.language === 'en' ? 'en' : 'ar';
    const tr = useLocalize();
    const { selectedProduct, fetchProductById, error, clearSelectedProduct } = useProductStore();
    const [quantity, setQuantity] = useState(1);
    // The id whose request has finished. The store's own loading flag starts false, which showed
    // "not found" (and would set noindex) for a moment before the request even started.
    const [settledId, setSettledId] = useState(null);
    const settled = settledId === id;
    const product = settled && selectedProduct && String(selectedProduct.id) === id ? selectedProduct : null;

    const addToCart = useCartStore(state => state.addToCart);
    const cartItems = useCartStore(state => state.cartItems);
    const toggleWishlist = useWishlistStore(state => state.toggleWishlist);
    const isInWishlist = useWishlistStore(state => state.isInWishlist(product?.id));
    const addToComparison = useComparisonStore(state => state.addToComparison);
    const isInComparison = useComparisonStore(state => state.isInComparison(product?.id));
    const isAuthenticated = useAuthStore(state => state.isAuthenticated);

    const [addingStr, setAddingStr] = useState(false);
    const [relatedProducts, setRelatedProducts] = useState([]);

    useEffect(() => {
        let cancelled = false;
        if (!id) {
            setSettledId(id);
            return undefined;
        }
        fetchProductById(id).finally(() => !cancelled && setSettledId(id));
        return () => {
            cancelled = true;
            clearSelectedProduct();
        };
    }, [id, fetchProductById, clearSelectedProduct]);

    // Other products of the same category: internal links for search engines, choices for the visitor.
    const categoryId = product?.category_id ?? product?.category?.id;
    useEffect(() => {
        if (!categoryId) return undefined;
        let cancelled = false;
        getProducts({ category: categoryId, limit: 9 })
            .then((response) => {
                const items = response.data?.data?.items ?? [];
                if (!cancelled) setRelatedProducts(items.filter((item) => String(item.id) !== id).slice(0, 8));
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [categoryId, id]);

    // Old links (/product/12) and links with an outdated slug move to the canonical URL. Marked so the
    // pixel does not count the move as a second page view.
    const canonicalPath = product ? productPath(product) : null;
    useEffect(() => {
        if (canonicalPath && pathname !== canonicalPath) {
            navigate(canonicalPath, { replace: true, state: { canonicalRedirect: true } });
        }
    }, [canonicalPath, pathname, navigate]);

    const category = product?.category;
    const name = tr(product, 'name');
    const seo = product ? recordSeo(product, lng) : null;
    useSeo({
        ready: settled,
        title: seo?.title || t('product.not_found'),
        description: seo?.description,
        image: product?.image ? imageUrl(IMAGES_URL, product.image) : undefined,
        type: 'product',
        canonical: canonicalPath ?? undefined,
        noindex: !product,
        jsonLd: product
            ? jsonLdGraph([
                productJsonLd(product, { lng, imagesUrl: IMAGES_URL, category }),
                breadcrumbJsonLd([
                    { name: t('header.home'), path: '/' },
                    { name: t('header.products'), path: '/products' },
                    ...(category?.id ? [{ name: tr(category, 'name'), path: categoryPath(category) }] : []),
                    { name: shortName(name), path: canonicalPath },
                ]),
            ])
            : null,
    });

    useEffect(() => {
        if (product) {
            setQuantity(1); // Default to 1, not stock
            trackEvent('ViewContent', {
                content_ids: [product.id],
                content_type: 'product',
                value: product.price,
                currency: 'EGP'
            });
        }
    }, [product]);

    if (!settled) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-secondary"></div>
            </div>
        );
    }

    if (error || !product) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
                <p className="text-red-500 text-lg font-medium">{t('product.not_found')}</p>
                <Link to="/products" className="text-secondary hover:underline">
                    {t('product.back_to_products')}
                </Link>
            </div>
        );
    }

    const isAdded = cartItems.some(item => item.product_id === product.id);

    const handleWishlistToggle = async () => {
        if (!isAuthenticated) {
            toast.error(t('messages.login_required_wishlist'));
            navigate('/login');
            return;
        }
        try {
            await toggleWishlist(product);
        } catch {
            // Handled in store
        }
    };

    const handleComparisonToggle = async () => {
        if (!isAuthenticated) {
            toast.error(t('messages.login_required_compare'));
            navigate('/login');
            return;
        }
        try {
            await addToComparison(product);
        } catch {
            // Handled in store
        }
    };

    const handleAddToCart = async () => {
        if (isAdded) return;
        setAddingStr(true);
        try {
            await addToCart(product, quantity);
            trackEvent('AddToCart', {
                content_ids: [product.id],
                content_type: 'product',
                value: product.price,
                currency: 'EGP'
            });
        } catch (error) {
            console.error(error);
        } finally {
            setAddingStr(false);
        }
    };

    const handleBuyNow = async () => {
        setAddingStr(true);
        try {
            await addToCart(product, quantity);
            // trackEvent('InitiateCheckout', {
            //     content_ids: [product.id],
            //     content_type: 'product',
            //     value: product.price,
            //     currency: 'EGP'
            // });
            navigate('/checkout');
        } catch (error) {
            console.error(error);
        } finally {
            setAddingStr(false);
        }
    };

    return (
        <div className="container mx-auto px-4 py-8 font-sans transition-all duration-300">
            {/* Breadcrumb: the same trail as the BreadcrumbList structured data above */}
            <nav aria-label={t('product.breadcrumb')} className="flex items-center gap-2 text-sm text-gray-500 mb-8 overflow-x-auto whitespace-nowrap scrollbar-hide">
                <Link to="/" className="hover:text-secondary">{t('header.home')}</Link>
                <ChevronRight size={14} className="shrink-0 rtl:rotate-180" aria-hidden="true" />
                <Link to="/products" className="hover:text-secondary">{t('header.products')}</Link>
                {category?.id && (
                    <>
                        <ChevronRight size={14} className="shrink-0 rtl:rotate-180" aria-hidden="true" />
                        <Link to={categoryPath(category)} className="hover:text-secondary">{tr(category, 'name')}</Link>
                    </>
                )}
                <ChevronRight size={14} className="shrink-0 rtl:rotate-180" aria-hidden="true" />
                <span className="text-gray-900 font-medium truncate max-w-50" aria-current="page">{shortName(name)}</span>
            </nav>

            {/* Main Product View */}
            <ProductView
                product={product}
                quantity={quantity}
                setQuantity={setQuantity}
                onAddToCart={handleAddToCart}
                onBuyNow={handleBuyNow}
                onToggleWishlist={handleWishlistToggle}
                onToggleComparison={handleComparisonToggle}
                isInWishlist={isInWishlist}
                isInComparison={isInComparison}
                isAdded={isAdded}
                addingLoading={addingStr}
            />

            {/* Related Products */}
            {relatedProducts.length > 0 && (
                <div className="mt-20">
                    <SpecialProducts title={t('product.related_products')} products={relatedProducts} />
                </div>
            )}
        </div>
    );
}
