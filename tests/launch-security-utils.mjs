import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

export const DEFAULT_TIMEOUT_MS = 2_000;
const MAX_TIMEOUT_MS = 2_147_483_647;
const HTTP_SUCCESS_MIN = 200;
const HTTP_SUCCESS_LIMIT = 300;
const VK_PARAM_PREFIX = 'vk_';
const SIGNATURE_ALGORITHM = 'sha256';
const SIGNATURE_ENCODING = 'base64url';
const SIGNATURE_SEPARATOR = '&sign=';
const SIGNATURE_REPLACEMENTS = Object.freeze(['A', 'B']);
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

export function validateOptions({ request, observe, expectedPrincipal, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  assert.equal(typeof request, 'function', 'request must call the project handler');
  assert.equal(typeof observe, 'function', 'observe must read the project store');
  assert.ok(typeof expectedPrincipal === 'string' && expectedPrincipal.length > 0,
    'expectedPrincipal must identify the fixture account');
  assert.ok(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= MAX_TIMEOUT_MS,
    'timeoutMs must be a positive timer interval');
}

export function createLaunchQuery(params, secret) {
  validateLaunchParams(params);
  assert.ok(typeof secret === 'string' && secret.length > 0, 'a test secret is required');

  const query = Object.entries(params)
    .sort(compareParamKeys)
    .map(encodeParam)
    .join('&');
  const signature = createHmac(SIGNATURE_ALGORITHM, secret)
    .update(query)
    .digest(SIGNATURE_ENCODING);

  return `${query}${SIGNATURE_SEPARATOR}${signature}`;
}

function validateLaunchParams(params) {
  assert.ok(params && typeof params === 'object' && !Array.isArray(params), 'params must be an object');

  const entries = Object.entries(params);

  assert.ok(entries.length > 0, 'params must not be empty');

  for (const [key, value] of entries) {
    assert.ok(key.startsWith(VK_PARAM_PREFIX), 'fixture keys must start with vk_');
    assert.equal(typeof value, 'string', 'fixture values must be strings');
  }
}

function compareParamKeys([left], [right]) {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}

function encodeParam([key, value]) {
  return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

export function nextId(value, field) {
  assert.match(value, POSITIVE_INTEGER_PATTERN, `${field} must be a positive integer string`);

  return String(BigInt(value) + 1n);
}

export function splitSignedQuery(query) {
  const signIndex = query.lastIndexOf(SIGNATURE_SEPARATOR);
  const unsignedQuery = query.slice(0, signIndex);
  const signature = query.slice(signIndex + SIGNATURE_SEPARATOR.length);

  return { unsignedQuery, signature };
}

export function corruptSignature(signature) {
  const [replacement, fallback] = SIGNATURE_REPLACEMENTS;
  const firstCharacter = signature.startsWith(replacement) ? fallback : replacement;

  return `${firstCharacter}${signature.slice(1)}`;
}

export function replaceQueryParam(query, key, value) {
  const prefix = `${key}=`;

  return query.split('&')
    .map((pair) => pair.startsWith(prefix) ? `${prefix}${value}` : pair)
    .join('&');
}

export function omitParam(params, key) {
  return Object.fromEntries(Object.entries(params).filter(([name]) => name !== key));
}

export function isSuccessfulStatus(status) {
  return status >= HTTP_SUCCESS_MIN && status < HTTP_SUCCESS_LIMIT;
}

export async function withinTimeout(action, timeoutMs, label) {
  const controller = new AbortController();
  const timeout = createTimeout(controller, timeoutMs, label);

  try {
    return await Promise.race([
      Promise.resolve().then(() => action(controller.signal)),
      timeout.promise,
    ]);
  } finally {
    clearTimeout(timeout.timerId);
    controller.abort();
  }
}

function createTimeout(controller, timeoutMs, label) {
  let timerId;

  const promise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`${label}: timed out after ${timeoutMs} ms`));
      controller.abort();
    }, timeoutMs);
  });

  return { promise, timerId };
}
