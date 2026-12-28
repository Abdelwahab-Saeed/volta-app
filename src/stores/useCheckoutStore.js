import { create } from 'zustand';
import { checkout } from '@/api/orders.api';
import { useCartStore } from './useCartStore'; // To clear cart
import { useAuthStore } from './useAuthStore';
import { toast } from 'sonner';
import { trackEvent } from '@/lib/pixel';
import { goToPayment } from '@/lib/payment';
import { cartCheckoutScope, clearIdempotencyKey, getIdempotencyKey } from '@/lib/idempotency';
import i18n from '@/i18n';

export const useCheckoutStore = create((set, get) => ({
    isLoading: false,
    error: null,
    success: false,
    orderData: null,

    reset: () => set({ isLoading: false, error: null, success: false, orderData: null }),

    submitOrder: async (data, navigate) => {
        if (get().isLoading) return; // double click: the first request is still running
        set({ isLoading: true, error: null, success: false });
        const scope = cartCheckoutScope(data.items, data.coupon_code);
        try {
            const response = await checkout(data, getIdempotencyKey(scope));
            clearIdempotencyKey(scope);
            set({ success: true, orderData: response.data.data?.order || response.data.data, isLoading: false });

            // Online: pay first. The result page confirms the order and sends Purchase.
            const payment = response.data.data?.payment;
            if (payment) {
                useCartStore.getState().clearCart();
                goToPayment(payment, navigate);
                return;
            }

            toast.success(response.data.message || i18n.t('checkout.order_success'));

            // Meta Pixel: Track Purchase
            const cartStore = useCartStore.getState();
            const orderId = response.data.data?.order?.id || response.data.data?.id;
            trackEvent('Purchase', {
                content_ids: cartStore.cartItems.map(item => String(item.product_id)),
                content_type: 'product',
                value: cartStore.getCartTotal(),
                currency: 'EGP'
            }, { eventID: String(orderId) });

            // Clear cart
            useCartStore.getState().clearCart();

            // Orders page for signed-in customers; /orders requires login, so guests go home (the toast confirms the order).
            if (navigate) navigate(useAuthStore.getState().isAuthenticated ? '/orders' : '/', { replace: true });

        } catch (error) {
            console.error("Checkout Error:", error);
            const errorData = error.response?.data;
            let errorMessage = i18n.t('checkout.order_failed');

            // Handle specific error structures
            if (errorData) {
                if (errorData.message) {
                    errorMessage = errorData.message;
                }

                // Stock errors
                if (errorData.product && errorData.available !== undefined) {
                    errorMessage = i18n.t('checkout.insufficient_stock', { product: errorData.product, available: errorData.available });
                }
            }

            set({ error: errorData, isLoading: false });
            toast.error(errorMessage);
            throw error; // Re-throw to let component handle specific field errors if needed
        }
    }
}));
