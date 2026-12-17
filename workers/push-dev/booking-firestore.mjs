const root = 'https://firestore.googleapis.com/v1/projects/nail--dev/databases/(default)/documents';
export const validBookingId = id => typeof id === 'string' && /^[\w.-]{1,128}$/.test(id) && id !== '.' && id !== '..';
const timestamp = seconds => ({ timestampValue: new Date(seconds * 1000).toISOString() });
const seconds = field => Math.floor(Date.parse(field?.timestampValue) / 1000);

function booking(document, parent) {
  const prefix = `${parent}/bookings/`;
  const id = document.name?.startsWith(prefix) ? document.name.slice(prefix.length) : '';
  const fields = document.fields;
  if (!validBookingId(id) || !fields || fields.schemaVersion?.integerValue !== '2') return null;
  const starts = Math.ceil(Date.parse(fields.date?.timestampValue) / 1000);
  const created = seconds(fields.createdAtServer);
  const version = fields.versionId?.stringValue;
  return Number.isFinite(starts) && Number.isFinite(created) && validBookingId(version)
    ? { id, starts, created, createdMs: Date.parse(fields.createdAtServer.timestampValue),
      version, customer: fields.customerName?.stringValue ?? '' } : null;
}

export function bookingReader(binding, uid) {
  if (!binding || typeof uid !== 'string' || !uid || uid.length > 128 || uid.includes('/') || uid === '.' || uid === '..') {
    throw new Error('Booking reader unavailable');
  }
  const workspace = `users/${encodeURIComponent(uid)}/schemaV2/main`;
  const parent = `projects/nail--dev/databases/(default)/documents/users/${uid}/schemaV2/main`;
  const url = `${root}/${workspace}`;
  async function query(collectionId, where, limit, orderBy, startAfter) {
    const response = await binding.fetch(`${url}:runQuery`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId }], where, limit, orderBy, ...(startAfter ? { startAt: { values: startAfter, before: false } } : {}),
        select: { fields: (collectionId === 'bookings'
          ? ['schemaVersion', 'date', 'createdAtServer', 'versionId', 'updatedAt'] : ['name', 'position']).map(fieldPath => ({ fieldPath })) },
      } }),
    });
    if (!response.ok) throw new Error('Booking query failed');
    return (await response.json()).flatMap(item => item.document ? [item.document] : []);
  }
  return {
    async get(id) {
      if (!validBookingId(id)) return null;
      const mask = new URLSearchParams(['schemaVersion', 'date', 'createdAtServer', 'versionId', 'customerName']
        .map(field => ['mask.fieldPaths', field]));
      const response = await binding.fetch(`${url}/bookings/${encodeURIComponent(id)}?${mask}`);
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('Booking read failed');
      return booking(await response.json(), parent);
    },
    async window(fieldPath, from, to, cursor = null, limit = 20) {
      if (fieldPath !== 'date' && fieldPath !== 'updatedAt') throw new Error('Invalid booking query');
      const field = { fieldPath };
      const filter = (op, value) => ({ fieldFilter: { field, op, value: timestamp(value) } });
      const documents = await query('bookings', { compositeFilter: { op: 'AND', filters: [
        filter('GREATER_THAN_OR_EQUAL', from), filter('LESS_THAN_OR_EQUAL', to),
      ] } }, limit, [{ field }, { field: { fieldPath: '__name__' } }], cursor);
      const last = documents.at(-1);
      return {
        rows: documents.map(document => booking(document, parent)).filter(Boolean),
        cursor: documents.length === limit ? [last.fields[fieldPath], { referenceValue: last.name }] : null,
      };
    },
    async services(version) {
      if (!validBookingId(version)) return [];
      const rows = await query('entries', { fieldFilter: {
        field: { fieldPath: 'version' }, op: 'EQUAL', value: { stringValue: version },
      } }, 24);
      return rows.sort((a, b) => Number(a.fields.position?.integerValue) - Number(b.fields.position?.integerValue))
        .map(row => row.fields.name?.stringValue).filter(Boolean);
    },
  };
}
