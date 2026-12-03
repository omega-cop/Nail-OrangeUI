
import { useState, useEffect } from 'react';
import { accountStorageKey } from '../lib/accountStorage';

export const useShopSettings = (uid: string) => {
  const settingsKey = accountStorageKey(uid, 'nailSpaShopSettings');
  const [shopName, setShopName] = useState<string>(() => {
    try {
      const stored = localStorage.getItem(settingsKey);
      return stored ? JSON.parse(stored).shopName || 'Nail Spa' : 'Nail Spa';
    } catch {
      return 'Nail Spa';
    }
  });

  const [billTheme, setBillTheme] = useState<string>(() => {
    try {
      const stored = localStorage.getItem(settingsKey);
      return stored ? JSON.parse(stored).billTheme || 'default' : 'default';
    } catch {
      return 'default';
    }
  });

  const updateShopName = (name: string) => {
    setShopName(name);
  };

  const updateBillTheme = (theme: string) => {
    setBillTheme(theme);
  }

  useEffect(() => {
    try {
      localStorage.setItem(settingsKey, JSON.stringify({ shopName, billTheme }));
    } catch (error) {
      console.error("Error saving shop settings", error);
    }
  }, [shopName, billTheme, settingsKey]);

  return { shopName, updateShopName, billTheme, updateBillTheme };
};
