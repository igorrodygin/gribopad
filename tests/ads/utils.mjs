export const SCENARIO = Object.freeze({
  SUCCESS: 'success',
  UNAVAILABLE: 'unavailable',
  NOT_SHOWN: 'not-shown',
  CHECK_ERROR: 'check-error',
  SHOW_ERROR: 'show-error',
  UNSUPPORTED: 'unsupported',
  PENDING: 'pending',
});

export const SCENARIOS = Object.freeze(Object.values(SCENARIO));
export const DEFAULT_WAIT_TIMEOUT_MS = 1_000;

export const AD_METHOD = Object.freeze({
  CHECK: 'VKWebAppCheckNativeAds',
  SHOW: 'VKWebAppShowNativeAds',
});

export const AD_FORMAT = Object.freeze({
  REWARD: 'reward',
  INTERSTITIAL: 'interstitial',
});

export const CALL_STATE = Object.freeze({
  PENDING: 'pending',
  RESOLVED: 'resolved',
  REJECTED: 'rejected',
});

export const AD_METHODS = Object.freeze(Object.values(AD_METHOD));
const AD_FORMATS = Object.freeze(Object.values(AD_FORMAT));
const SHOW_OUTCOMES = Object.freeze([SCENARIO.SUCCESS, SCENARIO.NOT_SHOWN, SCENARIO.SHOW_ERROR]);
const NOT_SHOWN_SCENARIOS = Object.freeze([SCENARIO.UNAVAILABLE, SCENARIO.NOT_SHOWN]);

export function createMockError(message) {
  return new Error(`ads-mock: ${message}`);
}

export function validateScenario(scenario) {
  if (!SCENARIOS.includes(scenario)) {
    throw createMockError(`unknown scenario: ${scenario}`);
  }
}

export function validateParameters(parameters) {
  if (!parameters || !AD_FORMATS.includes(parameters.ad_format)) {
    throw createMockError('ad_format must be reward or interstitial');
  }

  if (parameters.use_waterfall !== undefined && typeof parameters.use_waterfall !== 'boolean') {
    throw createMockError('use_waterfall must be boolean');
  }
}

export function validateShowFormat(adFormat) {
  if (adFormat !== undefined && !AD_FORMATS.includes(adFormat)) {
    throw createMockError('unknown ad format');
  }
}

export function validateCompletion(outcome) {
  if (!SHOW_OUTCOMES.includes(outcome)) {
    throw createMockError(`unknown completion: ${outcome}`);
  }
}

export function validateClock(now) {
  if (typeof now !== 'function') {
    throw createMockError('now must be a function');
  }
}

export function validateWaitTimeout(timeoutMs) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw createMockError('timeoutMs must be positive');
  }
}

export function checkAvailability(scenario) {
  if (scenario === SCENARIO.CHECK_ERROR) {
    throw createMockError('simulated check failure');
  }

  return { result: scenario !== SCENARIO.UNAVAILABLE };
}

export function showResponse(scenario) {
  if (scenario === SCENARIO.SHOW_ERROR) {
    throw createMockError('simulated show failure');
  }

  return { result: !NOT_SHOWN_SCENARIOS.includes(scenario) };
}
