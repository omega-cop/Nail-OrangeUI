import type { Revision } from './firestoreRepositoryV2.ts';

const observed = Symbol('firestore-observed-version');
type Versioned = { [observed]?: Revision };

export function observedVersion(value: object): Revision | undefined {
  return (value as Versioned)[observed];
}

export function withObservedVersion<T extends object>(value: T, version?: Revision): T {
  return version ? { ...value, [observed]: version } : value;
}
