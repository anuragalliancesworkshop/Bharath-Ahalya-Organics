// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { useCallback, useEffect, useState } from 'react';

import { supabase } from './supabase';
import type { AppSettings } from './types';

export const SETTINGS_FIELDS = 'whatsapp_number, contact_phone, contact_email, location, instagram';

const empty: AppSettings = { whatsapp_number: null, contact_phone: null, contact_email: null, location: null, instagram: null };

/** The farm's contact details (WhatsApp, phone, email, location, Instagram), editable from the Farm tab. */
export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(empty);

  const reload = useCallback(async () => {
    const { data } = await supabase.from('app_settings').select(SETTINGS_FIELDS).eq('id', 1).maybeSingle();
    if (data) setSettings(data as AppSettings);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { settings, reload };
}
