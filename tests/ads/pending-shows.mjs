import { SCENARIO, createMockError, validateCompletion } from './utils.mjs';

export class PendingShows {
  _shows = [];
  _waiters = new Set();

  enqueue(call) {
    return new Promise((resolve, reject) => {
      this._shows.push({ call, resolve, reject });
      this._notifyWaiters(call);
    });
  }

  hasPending() {
    return this._shows.length > 0;
  }

  waitForShow(timeoutMs) {
    if (this.hasPending()) {
      return structuredClone(this._shows[0].call);
    }

    return this._createWaiter(timeoutMs);
  }

  _notifyWaiters(call) {
    for (const waiter of this._waiters) {
      clearTimeout(waiter.timer);
      waiter.resolve(structuredClone(call));
    }

    this._waiters.clear();
  }

  _createWaiter(timeoutMs) {
    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject, timer: null };

      waiter.timer = setTimeout(() => this._expireWaiter(waiter), timeoutMs);
      this._waiters.add(waiter);
    });
  }

  _expireWaiter(waiter) {
    this._waiters.delete(waiter);
    waiter.reject(createMockError('timed out waiting for the game to request a show'));
  }

  completeNext(outcome) {
    validateCompletion(outcome);

    const pendingShow = this._shows.shift();

    if (!pendingShow) {
      throw createMockError('no pending show');
    }

    this._settle(pendingShow, outcome);

    return pendingShow.call.id;
  }

  _settle(pendingShow, outcome) {
    if (outcome === SCENARIO.SHOW_ERROR) {
      pendingShow.reject(createMockError('simulated show failure'));
    } else {
      pendingShow.resolve({ result: outcome === SCENARIO.SUCCESS });
    }
  }

  dispose() {
    const outstandingShows = this._shows.splice(0);

    for (const pendingShow of outstandingShows) {
      pendingShow.reject(createMockError('mock disposed'));
    }

    for (const waiter of this._waiters) {
      clearTimeout(waiter.timer);
      waiter.reject(createMockError('mock disposed'));
    }

    this._waiters.clear();
  }
}
