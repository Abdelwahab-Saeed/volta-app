// The store's contact details (hotline, WhatsApp, email). They are managed in the admin settings
// (/api/settings: phone, whatsapp, email) and every page reads them through contactInfo(), so a change
// in the dashboard reaches the whole site. Pure, so src/lib/seo.js and the prerender script use it too.
//
// The defaults are what the dashboard starts with; they are shown only until the settings arrive (and if
// the request fails), so the buttons never render empty or jump.

export const CONTACT_DEFAULTS = Object.freeze({
    phone: '01222245464',
    whatsapp: '01287484676',
    email: 'info@volta-eg.com',
});

const filled = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** "01287484676" -> "+201287484676"; "19123" (short hotline) stays as it is. */
export function toInternational(number) {
    const n = String(number ?? '').replace(/[\s\-().]/g, '');
    if (!n) return '';
    if (n.startsWith('+')) return n;
    if (n.startsWith('00')) return `+${n.slice(2)}`;
    if (n.startsWith('20') && n.length === 12) return `+${n}`;
    if (n.startsWith('0')) return `+20${n.slice(1)}`;
    return n;
}

/** "+201287484676" -> "01287484676": how Egyptians read a number. Others stay international. */
export function toLocal(number) {
    const n = toInternational(number);
    return n.startsWith('+20') ? `0${n.slice(3)}` : n;
}

/**
 * Everything a component needs to show and link the contact details.
 * @param {object} settings the /api/settings payload (may be empty while loading)
 */
export function contactInfo(settings = {}) {
    const phone = filled(settings.phone) ?? CONTACT_DEFAULTS.phone;
    const whatsapp = filled(settings.whatsapp) ?? CONTACT_DEFAULTS.whatsapp;
    const email = filled(settings.email) ?? CONTACT_DEFAULTS.email;

    const phoneInternational = toInternational(phone);
    const whatsappInternational = toInternational(whatsapp);

    return {
        phone: toLocal(phone),
        phoneInternational,
        phoneHref: `tel:${phoneInternational}`,
        whatsapp: toLocal(whatsapp),
        whatsappInternational,
        // wa.me wants the number in international form without "+" or leading zeros.
        whatsappHref: `https://wa.me/${whatsappInternational.replace(/^\+/, '')}`,
        email,
        emailHref: `mailto:${email}`,
    };
}
