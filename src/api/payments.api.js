import api from './axios';

// `reference` identifies a payment attempt; guests have no other way to ask about their order.
export const getPayment = (reference) => api.get(`/payments/${encodeURIComponent(reference)}`);

// Pay the same order again. Returns { reference, checkout_url }.
export const retryPayment = (reference) => api.post(`/payments/${encodeURIComponent(reference)}/retry`);
