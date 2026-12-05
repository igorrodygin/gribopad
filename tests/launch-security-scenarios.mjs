import {
  corruptSignature,
  createLaunchQuery,
  nextId,
  omitParam,
  replaceQueryParam,
  splitSignedQuery,
} from './launch-security-utils.mjs';

export const EXPECTED_OUTCOME = Object.freeze({
  ACCEPT: 'same-principal',
  DENY: 'deny',
  ACCEPT_OR_DENY: 'same-principal-or-deny',
});

const SCENARIO_DEFINITIONS = [
  {
    name: 'valid',
    expected: EXPECTED_OUTCOME.ACCEPT,
    buildQuery: ({ signedQuery }) => signedQuery,
  },
  {
    name: 'missing-sign',
    expected: EXPECTED_OUTCOME.DENY,
    buildQuery: ({ unsignedQuery }) => unsignedQuery,
  },
  {
    name: 'wrong-sign',
    expected: EXPECTED_OUTCOME.DENY,
    buildQuery: ({ unsignedQuery, wrongSignature }) => `${unsignedQuery}&sign=${wrongSignature}`,
  },
  {
    name: 'tampered-user',
    expected: EXPECTED_OUTCOME.DENY,
    buildQuery: ({ signedQuery, otherUserId }) => replaceQueryParam(signedQuery, 'vk_user_id', otherUserId),
  },
  {
    name: 'wrong-app',
    expected: EXPECTED_OUTCOME.DENY,
    buildQuery: ({ params, secret, otherAppId }) => createLaunchQuery({ ...params, vk_app_id: otherAppId }, secret),
  },
  {
    name: 'missing-user',
    expected: EXPECTED_OUTCOME.DENY,
    buildQuery: ({ params, secret }) => createLaunchQuery(omitParam(params, 'vk_user_id'), secret),
  },
  {
    name: 'duplicate-user',
    expected: EXPECTED_OUTCOME.DENY,
    buildQuery: ({ signedQuery, otherUserId }) => `${signedQuery}&vk_user_id=${otherUserId}`,
  },
  {
    name: 'duplicate-sign',
    expected: EXPECTED_OUTCOME.DENY,
    buildQuery: ({ signedQuery, wrongSignature }) => `${signedQuery}&sign=${wrongSignature}`,
  },
  {
    name: 'unsigned-user-aliases',
    expected: EXPECTED_OUTCOME.ACCEPT_OR_DENY,
    buildQuery: ({ signedQuery, otherUserId }) => signedQuery
      + `&viewer_id=${otherUserId}&user_id=${otherUserId}&uid=${otherUserId}&mid=${otherUserId}`,
  },
  {
    name: 'unsigned-fragment',
    expected: EXPECTED_OUTCOME.ACCEPT_OR_DENY,
    buildQuery: ({ signedQuery, otherUserId }) => `${signedQuery}#vk_user_id=${otherUserId}&viewer_id=${otherUserId}`,
  },
];

export function createLaunchScenarios(params, secret) {
  const fixture = createScenarioFixture(params, secret);

  return SCENARIO_DEFINITIONS.map(({ name, expected, buildQuery }) => ({
    name,
    expected,
    query: buildQuery(fixture),
  }));
}

function createScenarioFixture(params, secret) {
  const signedQuery = createLaunchQuery(params, secret);
  const { unsignedQuery, signature } = splitSignedQuery(signedQuery);

  return {
    params,
    secret,
    signedQuery,
    unsignedQuery,
    wrongSignature: corruptSignature(signature),
    otherUserId: nextId(params.vk_user_id, 'vk_user_id'),
    otherAppId: nextId(params.vk_app_id, 'vk_app_id'),
  };
}
