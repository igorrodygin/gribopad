export const DEFAULT_TIMEOUT_MS = 1_000;

export const CALL_STATE = Object.freeze({
  PENDING: 'pending',
  RESOLVED: 'resolved',
  REJECTED: 'rejected',
});

export const CALL_OUTCOME = Object.freeze({
  RESOLVE: 'resolve',
  REJECT: 'reject',
});

export const JOURNAL_KIND = Object.freeze({
  FAILURE: 'failure',
  SEND: 'send',
  SUPPORTS: 'supportsAsync',
  SUBSCRIBE: 'subscribe',
  UNSUBSCRIBE: 'unsubscribe',
  EVENT: 'event',
  DISPOSE: 'dispose',
});

export function simulatorError(message) {
  return new Error(`bridge-simulator: ${message}`);
}

export function validateMethod(method) {
  if (typeof method !== 'string' || method.trim() !== method || method.length === 0) {
    throw simulatorError('method must be a non-empty trimmed string');
  }
}

export function validateTimeout(value, name) {
  if (!Number.isFinite(value) || value <= 0) {
    throw simulatorError(`${name} must be a positive number`);
  }
}

export function logValue(value) {
  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }

  return structuredClone(value);
}

export function readSimulatorOptions(options = {}) {
  const {
    support = {},
    responseTimeoutMs = DEFAULT_TIMEOUT_MS,
    waitTimeoutMs = DEFAULT_TIMEOUT_MS,
    now = () => Date.now(),
  } = options;

  validateTimeout(responseTimeoutMs, 'responseTimeoutMs');
  validateTimeout(waitTimeoutMs, 'waitTimeoutMs');
  validateSupport(support);
  validateClock(now);

  return { support, responseTimeoutMs, waitTimeoutMs, now };
}

export function createSupportedMethods(support) {
  const supportedMethods = new Map();

  for (const [method, isSupported] of Object.entries(support)) {
    validateMethod(method);
    if (typeof isSupported !== 'boolean') {
      throw simulatorError(`support for ${method} must be boolean`);
    }
    supportedMethods.set(method, isSupported);
  }

  return supportedMethods;
}

function validateSupport(support) {
  if (!support || typeof support !== 'object' || Array.isArray(support)) {
    throw simulatorError('support must be an object with explicit boolean values');
  }
}

function validateClock(now) {
  if (typeof now !== 'function') {
    throw simulatorError('now must be a function');
  }
}
