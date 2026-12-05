import { CALL_OUTCOME, CALL_STATE, JOURNAL_KIND, logValue, validateTimeout } from './bridge-simulator-utils.mjs';

export class BridgeCallQueue {
  _context;
  _responseTimeoutMs;
  _waitTimeoutMs;
  _calls = [];
  _operations = new Map();
  _waiters = new Set();

  constructor(context, { responseTimeoutMs, waitTimeoutMs }) {
    this._context = context;
    this._responseTimeoutMs = responseTimeoutMs;
    this._waitTimeoutMs = waitTimeoutMs;
  }

  async send(method, params) {
    this._context.requireMethod(method);

    const parameters = this._cloneParams(method, params);
    const call = this._createCall(method, parameters);

    if (!this._context.isSupported(method)) {
      throw this._rejectUnsupported(call);
    }

    return this._startOperation(call);
  }

  _cloneParams(method, params) {
    try {
      return structuredClone(params);
    } catch {
      throw this._context.failure(`${method}: parameters are not structured-cloneable`);
    }
  }

  _createCall(method, params) {
    const call = {
      id: this._calls.length + 1,
      method,
      params,
      requestedAt: this._context.now(),
      state: CALL_STATE.PENDING,
    };

    this._calls.push(call);
    this._context.record(JOURNAL_KIND.SEND, { callId: call.id, method, params });

    return call;
  }

  _rejectUnsupported(call) {
    const error = this._context.failure(`send to unsupported method: ${call.method}`);

    this._completeCall(call, CALL_OUTCOME.REJECT, logValue(error));

    return error;
  }

  _startOperation(call) {
    return new Promise((resolve, reject) => {
      const operation = { call, resolve, reject, timer: null, claimed: false };

      this._operations.set(call.id, operation);
      operation.timer = setTimeout(() => this._expireOperation(operation), this._responseTimeoutMs);
      this._deliverCall(operation);
    });
  }

  _expireOperation(operation) {
    const { id, method } = operation.call;
    const error = this._context.failure(`timed out waiting for response to ${method}, call ${id}`);

    this._settle(id, CALL_OUTCOME.REJECT, error);
  }

  _settle(callId, outcome, value) {
    const operation = this._operations.get(callId);

    if (!operation || operation.call.state !== CALL_STATE.PENDING) {
      throw this._context.failure(`call ${callId} is not pending`);
    }

    const { deliveredValue, recordedValue } = this._cloneResponse(callId, value);

    clearTimeout(operation.timer);
    this._completeCall(operation.call, outcome, recordedValue);
    operation[outcome](deliveredValue);
  }

  _cloneResponse(callId, value) {
    try {
      return { deliveredValue: structuredClone(value), recordedValue: logValue(value) };
    } catch {
      throw this._context.failure(`call ${callId}: response is not structured-cloneable`);
    }
  }

  _completeCall(call, outcome, recordedValue) {
    const resolved = outcome === CALL_OUTCOME.RESOLVE;

    call.state = resolved ? CALL_STATE.RESOLVED : CALL_STATE.REJECTED;
    call.completedAt = this._context.now();
    call[resolved ? 'result' : 'error'] = recordedValue;
    this._context.record(outcome, { callId: call.id, value: recordedValue });
  }

  _createCallHandle(operation) {
    return Object.freeze({
      id: operation.call.id,
      method: operation.call.method,
      params: structuredClone(operation.call.params),
      resolve: (value) => this._respond(operation.call.id, CALL_OUTCOME.RESOLVE, value),
      reject: (error) => this._respond(operation.call.id, CALL_OUTCOME.REJECT, error),
    });
  }

  _respond(callId, outcome, value) {
    this._context.requireActive();
    this._settle(callId, outcome, value);
  }

  _deliverCall(operation) {
    for (const waiter of this._waiters) {
      if (waiter.method !== operation.call.method) {
        continue;
      }

      clearTimeout(waiter.timer);
      this._waiters.delete(waiter);
      operation.claimed = true;
      waiter.resolve(this._createCallHandle(operation));
      break;
    }
  }

  async waitForCall(method, { timeoutMs = this._waitTimeoutMs } = {}) {
    this._context.requireMethod(method);
    validateTimeout(timeoutMs, 'timeoutMs');

    const operation = this._findUnclaimedCall(method);

    if (operation) {
      operation.claimed = true;

      return this._createCallHandle(operation);
    }

    return this._waitForNextCall(method, timeoutMs);
  }

  _findUnclaimedCall(method) {
    for (const operation of this._operations.values()) {
      const { call, claimed } = operation;

      if (call.method === method && call.state === CALL_STATE.PENDING && !claimed) {
        return operation;
      }
    }

    return undefined;
  }

  _waitForNextCall(method, timeoutMs) {
    return new Promise((resolve, reject) => {
      const waiter = { method, resolve, reject, timer: null };

      waiter.timer = setTimeout(() => this._expireWaiter(waiter), timeoutMs);
      this._waiters.add(waiter);
    });
  }

  _expireWaiter(waiter) {
    this._waiters.delete(waiter);
    waiter.reject(this._context.failure(`timed out waiting for application call: ${waiter.method}`));
  }

  getCalls(method) {
    return structuredClone(this._calls.filter((call) => method === undefined || call.method === method));
  }

  getProblems() {
    const pendingCalls = this._calls.filter((call) => call.state === CALL_STATE.PENDING);
    const problems = [];

    if (pendingCalls.length > 0) {
      problems.push(`pending calls: ${pendingCalls.map((call) => call.id).join(', ')}`);
    }

    if (this._waiters.size > 0) {
      problems.push(`pending call waiters: ${this._waiters.size}`);
    }

    return problems;
  }

  dispose() {
    for (const operation of this._operations.values()) {
      if (operation.call.state === CALL_STATE.PENDING) {
        this._disposeOperation(operation);
      }
    }

    for (const waiter of this._waiters) {
      this._disposeWaiter(waiter);
    }

    this._waiters.clear();
  }

  _disposeOperation(operation) {
    const error = this._context.failure(`disposed with pending call ${operation.call.id}`);

    this._settle(operation.call.id, CALL_OUTCOME.REJECT, error);
  }

  _disposeWaiter(waiter) {
    clearTimeout(waiter.timer);
    waiter.reject(this._context.failure(`disposed while waiting for application call: ${waiter.method}`));
  }
}
