// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { useCallback, useEffect, useState } from 'react';

import { supabase } from './supabase';
import type { AppSettings } from './types';

// Every column ("*"): a column the database doesn't have yet (e.g. youtube, added 2026-12-06)
// then just comes back missing, instead of failing the whole read.
export const SETTINGS_FIELDS = '*';

const empty: AppSettings = {
  whatsapp_number: null,
  contact_phone: null,
  contact_email: null,
  location: null,
  instagram: null,
  harvest_place: null,
  scheduled_delivery_fee: 0,
};

/** The farm's contact details, harvest place and scheduled-delivery fee, editable from the Farm tab. */
export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(empty);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const { data } = await supabase.from('app_settings').select(SETTINGS_FIELDS).eq('id', 1).maybeSingle();
    if (data) {
      const row = data as AppSettings;
      setSettings({ ...row, scheduled_delivery_fee: Number(row.scheduled_delivery_fee ?? 0) });
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { settings, loaded, reload };
}
