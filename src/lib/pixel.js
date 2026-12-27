import { clarityEvent } from './clarity';

// Every event here also goes to Microsoft Clarity, by name only. Clarity runs even when the pixel is off or blocked.

/** Record a page view. */
export const trackPageView = () => {
    clarityEvent('PageView');
    if (typeof window !== 'undefined' && window.fbq) {
        window.fbq('track', 'PageView');
    }
};

/** Record a standard Meta event, e.g. trackEvent('AddToCart', { value, currency }, { eventID: '123' }). */
export const trackEvent = (event, data, options = {}) => {
    clarityEvent(event);
    if (typeof window !== 'undefined' && window.fbq) {
        window.fbq('track', event, data, options);
    }
};


/**
 * ViewContent / AddToCart data for one product. The id is the product id as a string, the same g:id the
 * catalog feed (volta-back /api/feeds/meta-catalog.xml) lists, so Meta matches the event to the catalog item.
 * The value is final_price (what the customer pays, the discount when there is one), like the feed's sale_price.
 */
export const productEventData = (product, quantity = 1) => ({
    content_ids: [String(product.id)],
    content_type: 'product',
    contents: [{ id: String(product.id), quantity }],
    value: Number(product.final_price ?? product.price ?? 0) * quantity,
    currency: 'EGP',
});
