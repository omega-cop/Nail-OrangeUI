export type ReadSource = 'server' | 'cache';
export type ReadObserver<T> = {
  value(value: T, source: ReadSource): void;
  error(error: unknown): void;
};
type Channel<T> = {
  observers: Set<ReadObserver<T>>;
  stop: () => void;
  current?: T;
  source?: ReadSource;
};

export class SharedReads {
  private readonly channels = new Map<string, Channel<unknown>>();
  private closed = false;

  get size() { return this.channels.size; }

  use<T>(key: string, start: (observer: ReadObserver<T>) => () => void, observer: ReadObserver<T>) {
    if (this.closed) throw new Error('Read session is closed.');
    let channel = this.channels.get(key) as Channel<T> | undefined;
    if (!channel) {
      const created: Channel<T> = { observers: new Set([observer]), stop: () => {} };
      this.channels.set(key, created as Channel<unknown>);
      try {
        created.stop = start({
          value: (value, source) => {
            if (this.channels.get(key) !== created) return;
            if (source === 'server') created.current = value;
            if (created.current === undefined) return;
            if (source === 'cache' && created.source === 'cache') return;
            created.source = source;
            for (const subscriber of created.observers) subscriber.value(created.current, source);
          },
          error: error => {
            if (this.channels.get(key) !== created) return;
            this.channels.delete(key);
            created.stop();
            for (const subscriber of created.observers) subscriber.error(error);
            created.observers.clear();
          },
        });
      } catch (error) {
        this.channels.delete(key);
        throw error;
      }
      channel = created;
    } else {
      channel.observers.add(observer);
      const joined = channel;
      // Avoid a synchronous replay to a consumer that immediately unmounts.
      queueMicrotask(() => {
        if (this.channels.get(key) === joined && joined.observers.has(observer) && joined.current !== undefined) {
          observer.value(joined.current, joined.source!);
        }
      });
    }

    const joined = channel;
    return () => {
      joined.observers.delete(observer);
      // React can release and reattach a consumer in the same Strict Mode effect pass.
      queueMicrotask(() => {
        if (this.channels.get(key) === joined && !joined.observers.size) {
          this.channels.delete(key);
          joined.stop();
        }
      });
    };
  }

  close() {
    this.closed = true;
    for (const channel of this.channels.values()) {
      channel.observers.clear();
      channel.stop();
    }
    this.channels.clear();
  }
}
