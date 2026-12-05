import { PendingShows } from './pending-shows.mjs';
import {
  AD_METHOD,
  AD_METHODS,
  CALL_STATE,
  DEFAULT_WAIT_TIMEOUT_MS,
  SCENARIO,
  checkAvailability,
  createMockError,
  showResponse,
  validateClock,
  validateParameters,
  validateScenario,
  validateShowFormat,
  validateWaitTimeout,
} from './utils.mjs';

export { SCENARIOS } from './utils.mjs';

export class AdsMock {
  _scenario;
  _now;
  _isDisposed = false;
  _calls = [];
  _pendingShows = new PendingShows();
  bridge;

  constructor({ scenario = SCENARIO.SUCCESS, now = () => Date.now() } = {}) {
    validateScenario(scenario);
    validateClock(now);

    this._scenario = scenario;
    this._now = () => now();
    this.bridge = this._createBridge();
  }

  _createBridge() {
    return Object.freeze({
      supportsAsync: this.supportsAsync.bind(this),
      send: this.send.bind(this),
    });
  }

  async supportsAsync(method) {
    return !this._isDisposed && AD_METHODS.includes(method) && this._scenario !== SCENARIO.UNSUPPORTED;
  }

  async send(method, parameters) {
    const call = this._createCall(method, parameters);
    const requestScenario = this._scenario;

    try {
      const result = this._getResponse(call, parameters, requestScenario);
      const response = method === AD_METHOD.CHECK ? result : await result;

      return this._resolveCall(call, response);
    } catch (error) {
      throw this._rejectCall(call, error);
    } finally {
      call.completedAt = this._now();
    }
  }

  _createCall(method, parameters) {
    const call = {
      id: this._calls.length + 1,
      kind: 'send',
      method,
      params: structuredClone(parameters),
      requestedAt: this._now(),
      state: CALL_STATE.PENDING,
    };

    this._calls.push(call);

    return call;
  }

  _getResponse(call, parameters, scenario) {
    this._validateRequest(call.method, parameters, scenario);

    return call.method === AD_METHOD.CHECK
      ? checkAvailability(scenario)
      : this._showAd(scenario, call);
  }

  _validateRequest(method, parameters, scenario) {
    this._requireActive();

    if (!AD_METHODS.includes(method)) {
      throw createMockError(`method outside mock scope: ${method}`);
    }

    validateParameters(parameters);

    if (scenario === SCENARIO.UNSUPPORTED) {
      throw createMockError('method unsupported in local scenario');
    }
  }

  _showAd(scenario, call) {
    if (scenario === SCENARIO.PENDING) {
      return this._pendingShows.enqueue(call);
    }

    return showResponse(scenario);
  }

  _resolveCall(call, response) {
    call.state = CALL_STATE.RESOLVED;
    call.result = structuredClone(response);

    return response;
  }

  _rejectCall(call, error) {
    call.state = CALL_STATE.REJECTED;
    call.error = error.message;

    return error;
  }

  getCalls() {
    return structuredClone(this._calls);
  }

  getShowCalls(adFormat) {
    validateShowFormat(adFormat);

    const showCalls = this._calls.filter((call) => {
      return call.method === AD_METHOD.SHOW && (adFormat === undefined || call.params?.ad_format === adFormat);
    });

    return structuredClone(showCalls);
  }

  async waitForPendingShow({ timeoutMs = DEFAULT_WAIT_TIMEOUT_MS } = {}) {
    this._requireActive();
    validateWaitTimeout(timeoutMs);

    if (!this._pendingShows.hasPending() && this._scenario !== SCENARIO.PENDING) {
      throw createMockError('waitForPendingShow requires the pending scenario');
    }

    return this._pendingShows.waitForShow(timeoutMs);
  }

  completeNextShow(outcome = SCENARIO.SUCCESS) {
    return this._pendingShows.completeNext(outcome);
  }

  setScenario(nextScenario) {
    this._requireActive();
    validateScenario(nextScenario);

    this._scenario = nextScenario;
  }

  dispose() {
    this._isDisposed = true;
    this._pendingShows.dispose();
  }

  _requireActive() {
    if (this._isDisposed) {
      throw createMockError('mock disposed');
    }
  }

  _createPublicInterface() {
    return Object.freeze({
      bridge: this.bridge,
      getCalls: this.getCalls.bind(this),
      getShowCalls: this.getShowCalls.bind(this),
      waitForPendingShow: this.waitForPendingShow.bind(this),
      completeNextShow: this.completeNextShow.bind(this),
      dispose: this.dispose.bind(this),
      setScenario: this.setScenario.bind(this),
    });
  }
}

export function createAdsMock(options) {
  return new AdsMock(options)._createPublicInterface();
}

if (typeof process !== 'undefined' && process.versions?.node && process.argv[1]) {
  const { pathToFileURL } = await import('node:url');

  if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
      const { AdsMockCli } = await import('./cli.mjs');

      await new AdsMockCli(createAdsMock).run(process.argv.slice(2));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
