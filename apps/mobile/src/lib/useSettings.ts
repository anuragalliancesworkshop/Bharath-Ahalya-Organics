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
};

/** The farm's contact details and harvest place, editable from the Farm tab. */
export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(empty);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const { data } = await supabase.from('app_settings').select(SETTINGS_FIELDS).eq('id', 1).maybeSingle();
    if (data) setSettings(data as AppSettings);
    setLoaded(true);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { settings, loaded, reload };
}
