import { accountStorageKey } from '../lib/accountStorage';
import { usePersistedState } from './usePersistedState';

export const useShopSettings = (uid: string) => {
  const settingsKey = accountStorageKey(uid, 'nailSpaShopSettings');
  const [settings, persist] = usePersistedState(settingsKey, () => {
    try {
      const stored = JSON.parse(localStorage.getItem(settingsKey) ?? 'null');
      return { shopName: stored?.shopName || 'Nail Spa', billTheme: stored?.billTheme || 'default' };
    } catch {
      return { shopName: 'Nail Spa', billTheme: 'default' };
    }
  });

  return {
    ...settings,
    updateShopName: (shopName: string) => persist(previous => ({ ...previous, shopName })),
    updateBillTheme: (billTheme: string) => persist(previous => ({ ...previous, billTheme })),
  };
};
