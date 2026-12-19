type NailStorageKey =
  | 'avatarId'
  | 'nailSpaSales'
  | 'nailSpaBills'
  | 'nailSpaBookings'
  | 'nailSpaCustomers'
  | 'nailSpaServices'
  | 'nailSpaCategories'
  | 'nailSpaShopSettings'
  | 'nailSpaNotifiedBookings';

export function accountStorageKey(uid: string, key: NailStorageKey): string {
  return `nailSpa:account:${encodeURIComponent(uid)}:${key}`;
}
