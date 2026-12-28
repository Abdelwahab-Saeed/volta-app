import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { getPayment, retryPayment } from '@/api/payments.api';
import { Button } from '@/components/ui/button';
import { useContact } from '@/hooks/useContact';
import { goToPayment } from '@/lib/payment';
import { trackEvent } from '@/lib/pixel';
import { useAuthStore } from '@/stores/useAuthStore';

const POLL_MS = 3000;
const POLL_LIMIT = 40; // two minutes, then the customer refreshes or tries again
const HIDE_PAY_POLLS = 6; // someone who has just paid is not asked to pay for the first seconds

/** Purchase is sent once per order, also when the page is refreshed (eventID = the backend's copy). */
function trackPurchaseOnce(payment) {
    const key = `purchase-sent:${payment.order_id}`;
    try {
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, '1');
    } catch { /* storage unavailable: Meta still drops a repeat by its eventID */ }

    trackEvent('Purchase', {
        content_ids: payment.product_ids.map(String),
        content_type: 'product',
        value: payment.total_amount,
        currency: 'EGP',
    }, { eventID: String(payment.order_id) });
}

/**
 * Where Paymob sends the customer back to: /payment/result?ref=... What Paymob adds to the address is only a
 * hint for the wording; whether the order is paid comes from our API.
 */
export default function PaymentResult() {
    const [params] = useSearchParams();
    const reference = params.get('ref') || '';

    // Another attempt starts from zero
    return <Result key={reference} reference={reference} saysPaid={params.get('success') === 'true'} />;
}

function Result({ reference, saysPaid }) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const contact = useContact();
    const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
    const [payment, setPayment] = useState(null);
    const [notFound, setNotFound] = useState(!reference);
    const [polls, setPolls] = useState(0);
    const [retrying, setRetrying] = useState(false);

    const status = payment?.payment_status;
    const waiting = !notFound && (!payment || status === 'awaiting');

    useEffect(() => {
        if (!waiting || polls >= POLL_LIMIT) return;
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const { data } = await getPayment(reference);
                if (!cancelled) setPayment(data.data);
            } catch (error) {
                if (!cancelled && error.response?.status === 404) setNotFound(true);
            } finally {
                if (!cancelled) setPolls((count) => count + 1);
            }
        }, polls === 0 ? 0 : POLL_MS);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [waiting, polls, reference]);

    useEffect(() => {
        if (status === 'paid') trackPurchaseOnce(payment);
    }, [status, payment]);

    // Back from Paymob's page can restore this page as it was left, with the button still spinning
    useEffect(() => {
        const onShow = (event) => { if (event.persisted) { setRetrying(false); setPolls(0); } };
        window.addEventListener('pageshow', onShow);
        return () => window.removeEventListener('pageshow', onShow);
    }, []);

    const payAgain = useCallback(async () => {
        setRetrying(true);
        try {
            const { data } = await retryPayment(reference);
            goToPayment(data.data, navigate);
        } catch (error) {
            toast.error(error.response?.data?.message || t('common.error'));
            setRetrying(false);
            setPolls(0); // 409: it was paid or closed meanwhile, so ask again
        }
    }, [reference, navigate, t]);

    let view;
    if (notFound) view = { icon: 'problem', title: t('payment.not_found'), text: t('payment.not_found_text') };
    else if (status === 'paid') view = { icon: 'done', title: t('payment.paid'), text: t('payment.paid_text') };
    else if (status === 'expired' || status === 'cancelled') view = { icon: 'problem', title: t('payment.expired'), text: t('payment.expired_text') };
    else if (status === 'refund_needed') view = { icon: 'problem', title: t('payment.refund_needed'), text: t('payment.refund_needed_text', { phone: contact.phone }) };
    else if (status === 'refunded') view = { icon: 'done', title: t('payment.refunded'), text: t('payment.refunded_text') };
    else if (payment?.declined) view = { icon: 'problem', title: t('payment.declined'), text: t('payment.declined_text'), pay: true };
    else if (!payment || (saysPaid && polls < HIDE_PAY_POLLS)) view = { icon: 'loading', title: t('payment.checking'), text: t('payment.checking_text') };
    else view = { icon: 'waiting', title: t('payment.unpaid'), text: t(saysPaid ? 'payment.delayed_text' : 'payment.unpaid_text', { phone: contact.phone }), pay: true };

    return (
        <div className="min-h-[60vh] flex items-center justify-center bg-light-background px-4 py-12">
            <div className="w-full max-w-lg rounded-2xl bg-white p-8 text-center shadow-sm" role="status" aria-live="polite">
                <StatusIcon name={view.icon} />
                <h1 className="mt-5 text-2xl font-bold text-primary">{view.title}</h1>
                {payment && (
                    <p className="mt-2 font-semibold text-slate-600">
                        {t('payment.order', { id: payment.order_id })} · {payment.total_amount.toFixed(2)} {t('common.currency')}
                    </p>
                )}
                <p className="mt-3 leading-relaxed text-slate-600">{view.text}</p>

                <div className="mt-7 flex flex-col gap-3">
                    {view.pay && (
                        <Button onClick={payAgain} disabled={retrying} className="h-12 bg-secondary text-lg text-white hover:bg-primary">
                            {retrying && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
                            {t(payment?.declined ? 'payment.try_again' : 'payment.pay_now')}
                        </Button>
                    )}
                    {view.icon !== 'loading' && (
                        <Link to={isAuthenticated && payment ? '/orders' : '/products'} className="py-2 font-semibold text-secondary hover:underline">
                            {t(isAuthenticated && payment ? 'payment.my_orders' : 'payment.keep_shopping')}
                        </Link>
                    )}
                </div>
            </div>
        </div>
    );
}

function StatusIcon({ name }) {
    const className = 'mx-auto h-16 w-16';
    if (name === 'done') return <CheckCircle2 className={`${className} text-green-600`} aria-hidden="true" />;
    if (name === 'problem') return <AlertTriangle className={`${className} text-red-500`} aria-hidden="true" />;
    if (name === 'waiting') return <Clock className={`${className} text-secondary`} aria-hidden="true" />;
    return <Loader2 className={`${className} animate-spin text-primary`} aria-hidden="true" />;
}
