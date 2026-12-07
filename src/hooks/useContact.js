import { useEffect, useMemo } from 'react';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { contactInfo } from '@/lib/contact';

/**
 * The store's phone, WhatsApp and email from the admin settings, with display text and links
 * (src/lib/contact.js). Loads the settings once for the whole app; until they arrive the defaults show.
 */
export function useContact() {
    const settings = useSettingsStore((state) => state.settings);
    const fetchSettings = useSettingsStore((state) => state.fetchSettings);

    useEffect(() => {
        fetchSettings();
    }, [fetchSettings]);

    return useMemo(() => contactInfo(settings), [settings]);
}
