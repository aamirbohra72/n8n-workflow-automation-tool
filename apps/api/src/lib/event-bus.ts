/**
 * Optional event bus — Kafka implementation deferred.
 * Apps can depend on this interface without coupling to a broker yet.
 */
export interface EventBus {
  publish(topic: string, payload: unknown): Promise<void>;
  subscribe(
    topic: string,
    handler: (payload: unknown) => Promise<void>,
  ): Promise<() => Promise<void>>;
}

/** No-op bus used until Kafka is wired up. */
export class NoopEventBus implements EventBus {
  async publish(_topic: string, _payload: unknown): Promise<void> {
    // intentionally empty
  }

  async subscribe(
    _topic: string,
    _handler: (payload: unknown) => Promise<void>,
  ): Promise<() => Promise<void>> {
    return async () => {
      // unsubscribe no-op
    };
  }
}

export const eventBus: EventBus = new NoopEventBus();
