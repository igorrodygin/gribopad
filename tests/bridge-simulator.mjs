import { BridgeCallQueue } from './bridge-call-queue.mjs';
import { BridgeEvents } from './bridge-events.mjs';
import {
  JOURNAL_KIND,
  createSupportedMethods,
  logValue,
  readSimulatorOptions,
  simulatorError,
  validateMethod,
} from './bridge-simulator-utils.mjs';

export class BridgeSimulator {
  _supportedMethods;
  _supportErrors = new Map();
  _journal = [];
  _issues = [];
  _disposed = false;
  _now;
  _callQueue;
  _events;
  bridge;

  constructor(options = {}) {
    const config = readSimulatorOptions(options);
    const { now } = config;

    this._now = () => now();
    this._supportedMethods = createSupportedMethods(config.support);

    const context = this._createContext();

    this._callQueue = new BridgeCallQueue(context, config);
    this._events = new BridgeEvents(context);
    this.bridge = this._createBridge();
  }

  _createContext() {
    return {
      now: this._now,
      record: this._record.bind(this),
      failure: this._failure.bind(this),
      requireActive: this._requireActive.bind(this),
      requireMethod: this._requireMethod.bind(this),
      isSupported: (method) => this._supportedMethods.get(method),
    };
  }

  _createBridge() {
    return Object.freeze({
      send: this._callQueue.send.bind(this._callQueue),
      supportsAsync: this.supportsAsync.bind(this),
      subscribe: this._events.subscribe.bind(this._events),
      unsubscribe: this._events.unsubscribe.bind(this._events),
    });
  }

  async supportsAsync(method) {
    this._requireMethod(method);

    if (this._supportErrors.has(method)) {
      return this._rejectSupportCheck(method);
    }

    const result = this._supportedMethods.get(method);

    this._record(JOURNAL_KIND.SUPPORTS, { method, result });

    return result;
  }

  _rejectSupportCheck(method) {
    const error = this._supportErrors.get(method);

    this._record(JOURNAL_KIND.SUPPORTS, { method, error: logValue(error) });

    throw error;
  }

  setSupport(method, isSupported) {
    this._requireMethod(method);
    if (typeof isSupported !== 'boolean') {
      throw this._failure('support value must be boolean');
    }

    this._supportedMethods.set(method, isSupported);
    this._supportErrors.delete(method);
  }

  setSupportError(method, error) {
    this._requireMethod(method);
    logValue(error);

    this._supportErrors.set(method, error);
  }

  waitForCall(method, options) {
    return this._callQueue.waitForCall(method, options);
  }

  emit(type, data) {
    this._events.emit(type, data);
  }

  getCalls(method) {
    return this._callQueue.getCalls(method);
  }

  getLog() {
    return structuredClone(this._journal);
  }

  getSubscriberCount() {
    return this._events.getSubscriberCount();
  }

  assertComplete({ requireNoSubscribers = false } = {}) {
    const problems = [
      ...this._issues,
      ...this._callQueue.getProblems(),
      ...this._events.getProblems(requireNoSubscribers),
    ];

    if (problems.length > 0) {
      throw simulatorError(problems.join('\n'));
    }
  }

  dispose() {
    if (this._disposed) {
      return;
    }

    this._disposed = true;
    this._callQueue.dispose();
    this._events.dispose();
    this._record(JOURNAL_KIND.DISPOSE);
  }

  _record(kind, details = {}) {
    this._journal.push({ sequence: this._journal.length + 1, at: this._now(), kind, ...details });
  }

  _failure(message) {
    this._issues.push(message);
    this._record(JOURNAL_KIND.FAILURE, { message });

    return simulatorError(message);
  }

  _requireActive() {
    if (this._disposed) {
      throw this._failure('simulator disposed');
    }
  }

  _requireMethod(method) {
    this._requireActive();

    try {
      validateMethod(method);
    } catch (error) {
      throw this._failure(error.message);
    }

    if (!this._supportedMethods.has(method)) {
      throw this._failure(`unconfigured method: ${method}`);
    }
  }

  _createPublicInterface() {
    return Object.freeze({
      bridge: this.bridge,
      waitForCall: this.waitForCall.bind(this),
      emit: this.emit.bind(this),
      assertComplete: this.assertComplete.bind(this),
      dispose: this.dispose.bind(this),
      getCalls: this.getCalls.bind(this),
      getLog: this.getLog.bind(this),
      getSubscriberCount: this.getSubscriberCount.bind(this),
      setSupport: this.setSupport.bind(this),
      setSupportError: this.setSupportError.bind(this),
    });
  }
}

export function createBridgeSimulator(options) {
  return new BridgeSimulator(options)._createPublicInterface();
}
