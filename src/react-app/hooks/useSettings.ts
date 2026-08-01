import { useState, useEffect } from 'react';

interface Settings {
  logo_url: string | null;
  company_name: string;
}

// Cache in memory to prevent duplicate requests
let settingsCache: Settings | null = null;
let settingsCacheTime = 0;
const CACHE_DURATION = 60000; // 1 minute cache

export function useSettings() {
  const [settings, setSettings] = useState<Settings>({
    logo_url: null,
    company_name: 'PUNTOGRAF DIGITAL SAS'
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadSettings = async () => {
      // Check cache first
      const now = Date.now();
      if (settingsCache && (now - settingsCacheTime) < CACHE_DURATION) {
        setSettings(settingsCache);
        setLoading(false);
        return;
      }

      try {
        const res = await fetch('/api/settings');
        if (res.ok) {
          const data = await res.json();
          const newSettings = {
            logo_url: data.logo_url || null,
            company_name: data.company_name || 'PUNTOGRAF DIGITAL SAS'
          };
          
          // Update cache
          settingsCache = newSettings;
          settingsCacheTime = now;
          
          setSettings(newSettings);
        }
      } catch (err) {
        console.error('Error loading settings:', err);
      } finally {
        setLoading(false);
      }
    };
    
    loadSettings();
  }, []);

  return { settings, loading };
}
