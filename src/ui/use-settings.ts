import { useEffect, useState } from 'react';
import { defaultSettings, readSettings, SETTINGS_KEY } from '../shared/settings';
import type { Settings } from '../shared/settings';
import { errorMessage } from '../shared/protocol';

export const isExtension = typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id);

export function useSettings(): { settings: Settings | null; error: string } {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!isExtension) {
      setSettings(defaultSettings());
      return;
    }
    let active = true;
    const refresh = (): void => {
      void readSettings()
        .then((value) => {
          if (active) {
            setSettings(value);
            setError('');
          }
        })
        .catch((reason: unknown) => {
          if (active) {
            setSettings(null);
            setError(errorMessage(reason));
          }
        });
    };
    const onChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ): void => {
      if (area === 'local' && SETTINGS_KEY in changes) refresh();
    };
    chrome.storage.onChanged.addListener(onChange);
    refresh();
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(onChange);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = settings?.theme ?? 'system';
  }, [settings?.theme]);
  return { settings, error };
}
