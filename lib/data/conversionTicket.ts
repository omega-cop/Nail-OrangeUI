type TicketStorage = Pick<Storage, 'getItem' | 'setItem'>;

// Only the operation ID, a draft digest and the acknowledgment flag survive reload.
export async function conversionTicket(storage: TicketStorage, uid: string, payload: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  const fingerprint = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const key = 'nailSpa:account:' + encodeURIComponent(uid) + ':conversion:' + fingerprint;
  const stored = storage.getItem(key);
  const operation = stored?.slice(1) ?? crypto.randomUUID();
  if (stored === null) storage.setItem(key, '0' + operation);
  return {
    operation,
    acknowledge() {
      if (storage.getItem(key) !== '0' + operation) return false;
      storage.setItem(key, '1' + operation);
      return true;
    },
  };
}
