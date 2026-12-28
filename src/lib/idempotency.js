/**
 * One key per checkout attempt, sent as the Idempotency-Key header: a double click, or a retry after a
 * timed-out request, gets the order the server already created instead of a second one.
 *
 * `scope` says what is being bought, so another selection gets another key. The key is kept in
 * sessionStorage to survive a refresh, and cleared once the order is placed.
 */
const memory = new Map(); // when sessionStorage is unavailable

const newKey = () =>
    (window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function getIdempotencyKey(scope) {
    try {
        const existing = sessionStorage.getItem(scope);
        if (existing) return existing;
        const created = newKey();
        sessionStorage.setItem(scope, created);
        return created;
    } catch {
        if (!memory.has(scope)) memory.set(scope, newKey());
        return memory.get(scope);
    }
}

export function clearIdempotencyKey(scope) {
    memory.delete(scope);
    try { sessionStorage.removeItem(scope); } catch { /* storage unavailable */ }
}

/** The scope of a cart checkout: the same products, quantities and coupon are the same attempt. */
export const cartCheckoutScope = (items, couponCode) =>
    `cart-checkout:${items.map((item) => `${item.product_id}x${item.quantity}`).sort().join(',')}:${couponCode || ''}`;
