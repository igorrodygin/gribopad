import assert from 'node:assert/strict';
import { createLaunchScenarios, EXPECTED_OUTCOME } from './launch-security-scenarios.mjs';
import {
  DEFAULT_TIMEOUT_MS,
  isSuccessfulStatus,
  validateOptions,
  withinTimeout,
} from './launch-security-utils.mjs';

export { createLaunchQuery } from './launch-security-utils.mjs';

const DENIED_HTTP_STATUSES = Object.freeze([400, 401, 403, 404, 422]);

export class LaunchSecurityChecker {
  _request;
  _observe;
  _expectedPrincipal;
  _timeoutMs;
  _scenarios;

  constructor(options) {
    validateOptions(options);

    const { timeoutMs = DEFAULT_TIMEOUT_MS } = options;

    this._request = options.request;
    this._observe = options.observe;
    this._expectedPrincipal = options.expectedPrincipal;
    this._timeoutMs = timeoutMs;
    this._scenarios = createLaunchScenarios(options.params, options.secret);
  }

  async check() {
    const results = [];

    for (const scenario of this._scenarios) {
      await this._checkScenario(scenario);
      results.push({ name: scenario.name, status: 'pass' });
    }

    return results;
  }

  async _checkScenario(scenario) {
    const before = scenario.expected === EXPECTED_OUTCOME.ACCEPT
      ? undefined
      : await this._readSnapshot(scenario.name);
    const response = await this._sendRequest(scenario);

    await this._assertResponse(scenario, response, before);
  }

  async _sendRequest({ name, query }) {
    const request = this._request;

    const response = await withinTimeout(
      (signal) => request({ query, signal }),
      this._timeoutMs,
      `${name}: request`,
    );

    assert.ok(Number.isInteger(response?.status), `${name}: request must return { status }`);

    return response;
  }

  async _readSnapshot(name) {
    const observe = this._observe;

    const snapshot = await withinTimeout(
      (signal) => observe({ signal }),
      this._timeoutMs,
      `${name}: observe`,
    );

    assert.notEqual(snapshot, undefined, `${name}: observe returned no snapshot`);

    return structuredClone(snapshot);
  }

  async _assertResponse({ name, expected }, response, before) {
    switch (expected) {
      case EXPECTED_OUTCOME.ACCEPT:
        return this._assertAuthenticatedResponse(name, response);

      case EXPECTED_OUTCOME.DENY:
        return this._assertDeniedResponse(name, response, before);

      case EXPECTED_OUTCOME.ACCEPT_OR_DENY:
        return this._assertSamePrincipalOrDenial(name, response, before);

      default:
        assert.fail(`${name}: unknown expected outcome: ${expected}`);
    }
  }

  _assertAuthenticatedResponse(name, response) {
    assert.ok(isSuccessfulStatus(response.status),
      `${name}: expected HTTP 2xx, got ${response.status}`);
    assert.equal(response.principal, this._expectedPrincipal, `${name}: unexpected principal`);
  }

  async _assertDeniedResponse(name, response, before) {
    assert.ok(DENIED_HTTP_STATUSES.includes(response.status),
      `${name}: expected denial, got ${response.status}`);

    const after = await this._readSnapshot(name);

    assert.deepEqual(after, before, `${name}: denied request changed stored data`);
  }

  async _assertSamePrincipalOrDenial(name, response, before) {
    if (isSuccessfulStatus(response.status)) {
      this._assertAuthenticatedResponse(name, response);

      return;
    }

    await this._assertDeniedResponse(name, response, before);
  }
}

export async function checkLaunchSecurity(options) {
  return new LaunchSecurityChecker(options).check();
}
