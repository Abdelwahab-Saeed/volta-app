export const paymentResultPath = (reference) => `/payment/result?ref=${encodeURIComponent(reference)}`;

/**
 * Send the customer to pay on Paymob's page. The result page goes into the history first, so pressing Back
 * there lands on "complete your payment" and not on a checkout whose order already exists.
 * Without a checkout_url (Paymob did not answer) the customer stays on the result page and can try again.
 */
export function goToPayment(payment, navigate) {
    navigate(paymentResultPath(payment.reference), { replace: true });
    if (payment.checkout_url) window.location.assign(payment.checkout_url);
}
