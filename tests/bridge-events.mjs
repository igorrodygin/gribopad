import { JOURNAL_KIND, validateMethod } from './bridge-simulator-utils.mjs';

export class BridgeEvents {
  _context;
  _subscribers = [];

  constructor(context) {
    this._context = context;
  }

  subscribe(listener) {
    this._context.requireActive();
    if (typeof listener !== 'function') {
      throw this._context.failure('subscriber must be a function');
    }

    this._subscribers.push(listener);
    this._context.record(JOURNAL_KIND.SUBSCRIBE, { count: this._subscribers.length });
  }

  unsubscribe(listener) {
    this._context.requireActive();

    const index = this._subscribers.indexOf(listener);

    if (index !== -1) {
      this._subscribers.splice(index, 1);
    }

    this._context.record(JOURNAL_KIND.UNSUBSCRIBE, { count: this._subscribers.length });
  }

  emit(type, data) {
    this._context.requireActive();
    validateMethod(type);

    const payload = structuredClone(data);

    this._context.record(JOURNAL_KIND.EVENT, { type, data: payload, subscriberCount: this._subscribers.length });

    for (const listener of [...this._subscribers]) {
      this._notify(listener, type, payload);
    }
  }

  _notify(listener, type, payload) {
    try {
      listener({ detail: { type, data: structuredClone(payload) } });
    } catch (error) {
      this._context.failure(`subscriber threw during ${type}: ${error?.message ?? String(error)}`);
      throw error;
    }
  }

  getSubscriberCount() {
    return this._subscribers.length;
  }

  getProblems(requireNoSubscribers) {
    if (requireNoSubscribers && this._subscribers.length > 0) {
      return [`active subscriptions: ${this._subscribers.length}`];
    }

    return [];
  }

  dispose() {
    this._subscribers.length = 0;
  }
}
