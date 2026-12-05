// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { useCallback, useEffect, useState } from 'react';

import { supabase } from './supabase';
import type { AppSettings } from './types';

/** App-wide settings (Bharath's WhatsApp number), editable from the Farm tab. */
export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>({ whatsapp_number: null });

  const reload = useCallback(async () => {
    const { data } = await supabase.from('app_settings').select('whatsapp_number').eq('id', 1).maybeSingle();
    if (data) setSettings(data as AppSettings);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { settings, reload };
}
