import api from './axios';

// expected_total = the total the customer saw (409 when prices changed); the idempotency key makes a
// retried/double-submitted request return the same order instead of a second one.
export const checkout = (data, idempotencyKey) =>
    api.post('/checkout', data, { headers: { 'Idempotency-Key': idempotencyKey } });

export const getOrders = () =>
    api.get('/orders');
