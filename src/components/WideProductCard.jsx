import React from 'react';
import { productPath } from '@/lib/seo';
import { Card, CardContent } from './ui/card';
import { ShoppingCart } from 'lucide-react';
import { Button } from './ui/button';

import { useCartStore } from "@/stores/useCartStore";
import { useWishlistStore } from "@/stores/useWishlistStore";
import { useComparisonStore } from "@/stores/useComparisonStore";
import { Loader2, Check, Heart, ArrowLeftRight } from "lucide-react";
import { useState } from "react";
import { useAuthStore } from '@/stores/useAuthStore';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useLocalize } from '@/lib/localize';
import SafeImage from './common/SafeImage';
import { trackEvent } from '@/lib/pixel';


export default function WideProductCard({ product }) {
  const addToCart = useCartStore((state) => state.addToCart);
  const cartItems = useCartStore((state) => state.cartItems);
  const toggleWishlist = useWishlistStore((state) => state.toggleWishlist);
  const isInWishlist = useWishlistStore((state) => state.isInWishlist(product.id));
  const addToComparison = useComparisonStore((state) => state.addToComparison);
  const removeFromComparison = useComparisonStore((state) => state.removeFromComparison);
  const isInComparison = useComparisonStore((state) => state.isInComparison(product.id));
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const isAdded = cartItems.some(item => item.product_id === product.id);
  const [addingStr, setAddingStr] = useState(false);
  const navigate = useNavigate();

  const { t } = useTranslation();
  const tr = useLocalize();
  // final_price is the selling price the API resolved (discount_price is 0, not null, when there is no discount).
  const hasDiscount = product.final_price < product.price;
  const handleWishlistToggle = async (e) => {
    e.preventDefault();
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

  const handleComparisonToggle = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error(t('messages.login_required_compare'));
      navigate('/login');
      return;
    }
    try {
      if (isInComparison) {
        await removeFromComparison(product.id);
      } else {
        await addToComparison(product);
      }
    } catch {
      // Errors are handled in store
    }
  };

  const handleAddToCart = async (e) => {
    e.preventDefault();
    if (isAdded) return;

    setAddingStr(true);
    await addToCart(product);
    trackEvent('AddToCart', {
      content_ids: [product.id],
      content_type: 'product',
      value: product.price,
      currency: 'EGP'
    });
    setAddingStr(false);
  };

  return (
    <Card className="border border-slate-200 overflow-hidden hover:shadow-lg transition-shadow">
      <CardContent className="p-0">
        <div className="flex flex-col sm:flex-row">
          {/* Image Section - Left Side */}
          <div className="p-4 sm:p-8 border-b sm:border-b-0 sm:border-l border-slate-200 flex items-center justify-center bg-white">
            <Link to={productPath(product)}>
              <SafeImage
                src={`${import.meta.env.VITE_IMAGES_URL}/${product.image}`}
                alt={tr(product, 'name')}
                className="object-contain max-h-48 sm:max-h-56 drop-shadow-lg transition-transform hover:scale-105"
              />
            </Link>
          </div>
          {/* Content Section - Right Side */}
          <div className="flex-1 p-4 sm:p-8 bg-white flex flex-col justify-between">
            {/* Product Title */}
            <div>
              <div className="flex justify-between items-start mb-2">
                <Link to={productPath(product)}>
                  <h3 className="text-xl sm:text-2xl font-bold text-primary hover:text-secondary transition-colors">
                    {tr(product, 'name')} {hasDiscount && (
                      <span className="bg-secondary text-white px-2 rounded-md text-sm shadow-md mr-2">
                        {`${Math.round((1 - (product.final_price / product.price)) * 100)}%`}
                      </span>
                    )}
                  </h3>
                </Link>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={handleWishlistToggle}
                    aria-label={t(isInWishlist ? 'a11y.remove_from_wishlist' : 'a11y.add_to_wishlist')}
                    aria-pressed={isInWishlist}
                    className={`p-2 bg-white rounded-full border border-slate-200 transition-colors ${isInWishlist ? 'text-red-500 bg-red-50 border-red-100' : 'hover:bg-red-50 hover:text-red-500'
                      }`}
                  >
                    <Heart size={20} fill={isInWishlist ? "currentColor" : "none"} />
                  </button>
                  <button
                    onClick={handleComparisonToggle}
                    aria-label={t(isInComparison ? 'a11y.remove_from_compare' : 'a11y.add_to_compare')}
                    aria-pressed={isInComparison}
                    className={`p-2 bg-white rounded-full border border-slate-200 transition-colors ${isInComparison ? 'text-primary bg-blue-50 border-blue-100' : 'hover:bg-blue-50 hover:text-primary'
                      }`}
                  >
                    <ArrowLeftRight size={20} />
                  </button>
                </div>
              </div>

              {tr(product, 'description') && (
                <p className="text-sm text-slate-600 text-start line-clamp-2 sm:line-clamp-3 mb-4">
                  {tr(product, 'description')}
                </p>
              )}
            </div>

            {/* Price and Add to Cart */}
            <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-4 mt-2 sm:mt-6">
              {/* Add to Cart Button */}
              <div className="flex flex-col gap-2 w-full sm:w-auto">
                <Button
                  onClick={handleAddToCart}
                  disabled={addingStr || isAdded}
                  className={`w-full sm:w-auto h-11 px-6 rounded-md transition-colors ${isAdded
                    ? "bg-green-500 hover:bg-green-600 text-white cursor-default"
                    : "bg-[#31A0D3] hover:bg-[#2890C2] text-white"
                    }`}
                >
                  <div className="flex gap-2 items-center justify-center">
                    {addingStr ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isAdded ? (
                      <>
                        <Check className="w-5 h-5" />
                        <span className="text-base font-medium">{t('product.added')}</span>
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="w-5 h-5" />
                        <span className="text-base font-medium">{t('product.add_to_cart')}</span>
                      </>
                    )}
                  </div>
                </Button>

                <Button
                  onClick={async (e) => {
                    e.preventDefault();
                    setAddingStr(true);
                    try {
                      await addToCart(product);
                      // trackEvent('InitiateCheckout', {
                      //   content_ids: [product.id],
                      //   content_type: 'product',
                      //   value: product.price,
                      //   currency: 'EGP'
                      // });
                      navigate('/checkout');
                    } catch (error) {
                      console.error(error);
                    } finally {
                      setAddingStr(false);
                    }
                  }}
                  disabled={addingStr}
                  className="w-full sm:w-auto h-11 px-6 rounded-md transition-colors bg-secondary hover:bg-[#0090c7] text-white"
                >
                  <span className="text-base font-medium">{t('product.buy_now')}</span>
                </Button>
              </div>

              {/* Price Section */}
              <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-1">
                {hasDiscount ? (
                  <>
                    <span className="text-sm text-slate-400 line-through order-2 sm:order-1">
                      {product.price?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {t('common.currency')}
                    </span>
                    <span className="text-2xl sm:text-3xl font-bold text-red-600 order-1 sm:order-2">
                      {product.final_price?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {t('common.currency')}
                    </span>
                  </>
                ) : (
                  <span className="text-2xl sm:text-3xl font-bold text-red-600">
                    {product.final_price?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {t('common.currency')}
                  </span>
                )}
              </div>
            </div>
          </div>


        </div>
      </CardContent>
    </Card>
  );
}