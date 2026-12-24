// Source of the machine-readable files of the VS Agent v5 Specification ([VSA-ADM-CONV-5]):
// schemas/admin.schema.json and schemas/tenancy.schema.json.
// These files are generated: change this script, not the files, then run
//   node tools/generate.mjs .
// from v5/vs-agent. It needs Node.js 20 or later and no package.
// An object that a client sends refuses an unknown field. An object that the agent returns can carry
// more fields. Where the specification gives no closed form for a value, the schema leaves it open.
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('usage: node tools/generate.mjs <directory of v5/vs-agent>');

const ref = (n) => ({ $ref: `#/$defs/${n}` });
const nullable = (s) => ({ anyOf: [s, { type: 'null' }] });
const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const en = (values, description) => ({ type: 'string', enum: values, ...(description ? { description } : {}) });
const arr = (items, extra = {}) => ({ type: 'array', items, ...extra });
const bool = { type: 'boolean' };
const int = (minimum = 0) => ({ type: 'integer', minimum });
const anyObject = (description) => ({ type: 'object', ...(description ? { description } : {}) });
// An object that the agent returns: every field is present ([VSP-API-4]).
const obj = (description, properties, extra = {}) => ({
  type: 'object', ...(description ? { description } : {}), required: Object.keys(properties), properties, ...extra,
});
// An object that a client sends: `required` is given, and an unknown field is refused.
const input = (description, required, properties) => ({
  type: 'object', ...(description ? { description } : {}), additionalProperties: false, required, properties,
});
// An object that adds fields to another one.
const extend = (base, description, properties, required = Object.keys(properties)) => ({
  description, allOf: [ref(base), { type: 'object', required, properties }],
});
const list = (item, description) => obj(description ?? 'A page of a list ([VSP-API-8]).', {
  items: arr(ref(item)), nextCursor: nullable(ref('OpaqueId')),
});

// ---------------------------------------------------------------- shared
const common = {
  DateTime: str('A datetime in UTC ([VSA-OVR-DT], [VSP-API-6]).', { pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]+)?Z$' }),
  Duration: str('A duration: a decimal number of seconds followed by `s` ([VSP-API-6]).', { pattern: '^[0-9]+(\\.[0-9]{1,9})?s$' }),
  RegistryId: str('An id of the registry, in decimal digits ([VSP-API-5]).', { pattern: '^(0|[1-9][0-9]{0,19})$' }),
  Account: str('An account of the registry, as its address ([VSP-API-5]).', { pattern: '^[a-z0-9]{1,32}1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{38,}$', maxLength: 128 }),
  Did: str('A decentralized identifier ([VSP-API-5]).', { pattern: '^did:[a-z0-9]+:.+$', maxLength: 2048 }),
  OpaqueId: str('An opaque id, reference, cursor or position ([VSP-API-5]).', { pattern: '^[A-Za-z0-9._-]{1,128}$' }),
  HttpsUrl: str('An https address.', { pattern: '^https://[^\\s]+$', maxLength: 4096 }),
};

// ---------------------------------------------------------------- tenancy
const CONDITIONS = ['preparing', 'prepared', 'active', 'closed', 'failed'];
const TENANCY_ERRORS = ['invalid-request', 'not-found', 'conflict', 'full', 'internal', 'unavailable'];
const FACT_TYPES = ['tenant.prepared', 'tenant.failed', 'tenant.active', 'tenant.exported', 'tenant.imported', 'tenant.closed',
  'tenant.next-identifier', 'tenant.rotated', 'tenant.identifier-lost', 'tenant.identifier-restored', 'installation.health', 'installation.accepting'];
const host = str('A fully qualified domain name, in lower case and in its ASCII form ([VSA-TEN-OPS-10]).', {
  pattern: '^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$',
});
const label = str('A label under `TENANT_DOMAIN`: the host is `<name>.<TENANT_DOMAIN>` ([VSA-TEN-OPS-2]).', { pattern: '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' });

const tenancy = {
  ...common,
  Host: host,
  Name: label,
  Condition: en(CONDITIONS, 'The condition of a tenant ([VSA-TEN-OPS-1], [VSA-LIFE-TEN-1]).'),
  Problem: {
    type: 'object', description: 'An error, as a problem details object ([VSA-TEN-CONV-3]).',
    required: ['type', 'status', 'title', 'detail'],
    properties: {
      type: en(TENANCY_ERRORS.map((c) => `urn:verana:vsa:tenancy:${c}`)),
      status: { type: 'integer', minimum: 400, maximum: 599 },
      title: { type: 'string' },
      detail: { type: 'string' },
      condition: { ...ref('Condition'), description: 'For `conflict`: the condition of the tenant.' },
    },
  },
  Installation: obj('The installation ([VSA-TEN-INST-1]).', {
    contractVersion: str('`major.minor`; `5.0` for this document.', { pattern: '^5\\.[0-9]+$' }),
    chainId: { type: 'string' },
    vprId: str('The identifier of the registry ([VSA-CFG-ENV-3]).'),
    tenants: { ...int(), description: 'The tenants that are not `closed`.' },
    limit: { ...int(), description: '`TENANT_LIMIT`.' },
    accepting: bool,
    healthy: bool,
    openPaths: arr({ type: 'string' }, { description: 'The open paths of a tenant ([VSA-PUB-OPEN-1]).' }),
    position: nullable(ref('OpaqueId')),
    eventStream: { ...bool, description: 'Whether the stream of facts is served ([VSA-TEN-FACTS-3]).' },
    containers: arr(str('A container of [VSA-VTI-CONT].')),
  }),
  NextIdentifier: obj('The next identifier of a tenant ([VSA-LIFE-ROT-1]).', {
    did: ref('Did'),
    host: ref('Host'),
    name: nullable(ref('Name')),
    transitionUntil: { ...nullable(ref('DateTime')), description: 'The end of the transition window of an identifier that a rotation replaced; `null` for another next identifier.' },
  }),
  Tenant: obj('A tenant ([VSA-TEN-OPS-1]).', {
    tenantId: ref('OpaqueId'),
    corporationId: ref('RegistryId'),
    host: ref('Host'),
    name: nullable(ref('Name')),
    condition: ref('Condition'),
    did: nullable(ref('Did')),
    vsAccount: nullable(ref('Account')),
    vsId: nullable(ref('RegistryId')),
    providerEntry: nullable(str('The DID URL of the provider entry given at activation ([VSA-TEN-OPS-5]).')),
    failure: { description: 'Why a preparation failed, or `null`. The specification gives no closed form for it.' },
    exportedAt: nullable(ref('DateTime')),
    importedAt: nullable(ref('DateTime')),
    address: nullable(ref('HttpsUrl')),
    nextIdentifier: nullable(ref('NextIdentifier')),
  }),
  TenantList: list('Tenant', 'The answer of **listTenants** ([VSA-TEN-OPS-4]).'),
  PrepareTenantRequest: {
    ...input('The body of **prepareTenant** ([VSA-TEN-OPS-2]).', ['corporationId', 'ownAccount'], {
      corporationId: ref('RegistryId'), ownAccount: bool, name: ref('Name'), host: ref('Host'),
    }),
    oneOf: [{ required: ['name'] }, { required: ['host'] }],
  },
  ActivateTenantRequest: input('The body of **activateTenant** ([VSA-TEN-OPS-5]).', ['vsId'], {
    vsId: ref('RegistryId'), providerEntry: str('A DID URL.'),
  }),
  ExportTenantRequest: input('The body of **exportTenant** ([VSA-TEN-OPS-6]).', ['destination'], { destination: ref('HttpsUrl') }),
  ImportTenantRequest: input('The body of **importTenant** ([VSA-TEN-OPS-14]).', ['source'], { source: ref('HttpsUrl') }),
  PrepareNextIdentifierRequest: {
    ...input('The body of **prepareNextIdentifier** ([VSA-TEN-OPS-12]).', [], { name: ref('Name'), host: ref('Host') }),
    oneOf: [{ required: ['name'] }, { required: ['host'] }],
  },
  HostAnswer: obj('The answer of **getHost** ([VSA-TEN-OPS-11]).', {
    host: ref('Host'), tenantId: ref('OpaqueId'), condition: ref('Condition'),
  }),
  Fact: obj('A fact ([VSA-TEN-FACTS-1]).', {
    position: ref('OpaqueId'),
    occurredAt: ref('DateTime'),
    type: str(`One of: ${FACT_TYPES.join(', ')}. A caller ignores a type it does not know.`),
    tenantId: nullable(ref('OpaqueId')),
    data: anyObject('The members that [VSA-TEN-FACTS-1] names for the type.'),
  }),
  Facts: obj('The answer of **listFacts** ([VSA-TEN-FACTS-2]).', {
    items: arr(ref('Fact')), nextPosition: nullable(ref('OpaqueId')), reset: bool,
  }),
};

// ---------------------------------------------------------------- administration
const ADMIN_ERRORS = ['invalid-request', 'unauthenticated', 'signature-invalid', 'not-admitted', 'not-allowed', 'not-found', 'state-conflict',
  'version-conflict', 'too-large', 'invalid-content', 'unsupported-media-type', 'rate-limited', 'internal', 'unavailable'];
const FLOW_TYPES = ['ONBOARDING', 'ISSUANCE', 'PRESENTATION'];
const FLOW_ROLES = ['APPLICANT', 'VALIDATOR', 'HOLDER', 'ISSUER', 'VERIFIER'];
const FLOW_STATUS = ['RUNNING', 'WAITING_PEER', 'WAITING_CHAIN', 'WAITING_INPUT', 'BLOCKED', 'COMPLETED', 'REFUSED', 'DECLINED', 'WITHDRAWN', 'FAILED'];
const STEP_KEYS = ['op.started', 'op.request', 'op.validating', 'op.information', 'op.result', 'op.offer', 'op.received', 'op.review', 'op.validation',
  'iss.request', 'iss.information', 'iss.offer', 'iss.recorded', 'iss.received', 'iss.published', 'iss.review', 'iss.offered', 'iss.recording', 'iss.delivered',
  'pres.received', 'pres.approval', 'pres.answered', 'pres.recorded', 'pres.presented', 'pres.requested', 'pres.answer', 'pres.recording'];
const STEP_STATES = ['DONE', 'CURRENT', 'UPCOMING', 'SKIPPED', 'FAILED'];
const CHANNEL_STATES = ['ESTABLISHED', 'NOT_CONNECTED', 'TERMINATED'];
const BLOCK_REASONS = ['NGF_ACCEPTANCE', 'EGF_ACCEPTANCE', 'BARRED', 'NO_ACCREDITATION', 'VS_ACCOUNT', 'BUDGET', 'FEES', 'FUNDS', 'EXCHANGE_RATE',
  'IDENTIFIER', 'VTJSC', 'UNAVAILABLE', 'TRANSACTION'];
const TASK_KINDS = ['ONBOARDING_REQUEST', 'ONBOARDING_INFORMATION', 'ONBOARDING_REVIEW', 'ONBOARDING_SIGN_VALIDATION', 'ISSUANCE_INFORMATION',
  'ISSUANCE_OFFER', 'ISSUANCE_REVIEW', 'PRESENTATION_APPROVAL'];
const TASK_ACTIONS = ['send', 'withdraw', 'abandon', 'request-information', 'validate', 'refuse', 'report-transaction', 'accept', 'decline', 'offer', 'approve'];
const STARTABLE = ['ISSUANCE_HOLDER', 'ISSUANCE_ISSUER', 'PRESENTATION_VERIFIER'];
const CREDENTIAL_STATES = ['NOT_YET_VALID', 'VALID', 'EXPIRED', 'REVOKED', 'ISSUER_NOT_RESOLVED'];
const PRESENTATION_VALUES = ['PUBLISHED', 'ON_REQUEST', 'ON_APPROVAL', 'PENDING_REPLACEMENT', 'PENDING_VALIDITY'];
const ISSUED_STATES = ['VALID', 'EXPIRED', 'REVOKED'];
const MADE_OUTCOMES = ['PRESENTED', 'DECLINED', 'REFUSED', 'NOTHING_TO_PRESENT'];
const RECEIVED_OUTCOMES = ['PRESENTED', 'INVALID', 'NO_LONGER_AVAILABLE', 'NO_ANSWER'];
const CHECKS = ['SIGNATURE', 'ISSUER_AUTHORIZED_AT_ISSUANCE', 'ISSUER_VERIFIED', 'NOT_REVOKED', 'WITHIN_VALIDITY', 'HOLDER_BINDING', 'ANCHORED'];
const EVENT_TYPES = ['flow.created', 'flow.changed', 'flow.ended', 'task.opened', 'task.closed', 'credential.received', 'credential.state',
  'credential.expiring', 'credential.issued', 'credential.revoked', 'presentation.made', 'presentation.received', 'settings.changed',
  'service.condition', 'service.identifier'];
const AUTHOR_KINDS = ['ACCOUNT', 'PERSON', 'APPLICATION', 'AGENT'];

const claims = anyObject('Claims, as the JSON Schema of the credential schema defines them ([VSA-ADM-TASK-3]).');
const schemaId = ref('SchemaId');
const identity = { description: 'The names that trust resolution gave, with its `trusted` value ([VSA-VPR-READ-4]). The specification gives no closed form for it.' };
const party = (what) => obj(what, { did: ref('Did'), identity });
const settingsMeta = { updatedAt: nullable(ref('DateTime')), updatedBy: nullable(ref('Author')) };

const flowSummaryProps = {
  flowId: ref('OpaqueId'),
  vsId: ref('RegistryId'),
  type: en(FLOW_TYPES),
  role: en(FLOW_ROLES),
  peer: nullable(ref('Peer')),
  schemaId: nullable(schemaId),
  schemaIds: arr(schemaId),
  accreditationId: nullable(ref('RegistryId')),
  validatorAccreditationId: nullable(ref('RegistryId')),
  exchangeIds: arr(ref('ExchangeId')),
  replaces: nullable(ref('ExchangeId')),
  parentFlowId: nullable(ref('OpaqueId')),
  reference: nullable(ref('OpaqueId')),
  status: en(FLOW_STATUS, 'The status ([VSA-ADM-FLOW-2]).'),
  steps: arr(ref('Step')),
  step: nullable(en(STEP_KEYS, 'The key of the current step.')),
  channel: nullable(en(CHANNEL_STATES)),
  channelId: nullable(ref('OpaqueId')),
  link: nullable(ref('Link')),
  tasks: arr(ref('TaskSummary'), { description: 'The open tasks of the flow. In **getFlow**, each one carries `data`.' }),
  block: nullable(ref('Block')),
  startedAt: ref('DateTime'),
  lastEventAt: ref('DateTime'),
  expiresAt: nullable(ref('DateTime')),
  version: ref('Version'),
};
const taskSummaryProps = {
  taskId: ref('OpaqueId'),
  flowId: ref('OpaqueId'),
  vsId: ref('RegistryId'),
  kind: en(TASK_KINDS),
  openedAt: ref('DateTime'),
  deadline: nullable(ref('DateTime')),
  actions: arr(en(TASK_ACTIONS), { description: 'The actions that the task accepts now ([VSA-ADM-TASK-6]).' }),
  canAct: bool,
  reason: nullable(str('Why the caller cannot act, when `canAct` is false ([VSA-ADM-TASK-5]).')),
  version: ref('Version'),
};
const credentialProps = {
  credentialId: ref('OpaqueId'),
  vsId: ref('RegistryId'),
  schemaId,
  ecosystemDid: ref('Did'),
  issuer: ref('Did'),
  container: ref('Container'),
  summary: anyObject('The claims that the agent selects for a list.'),
  validFrom: nullable(ref('DateTime')),
  validUntil: nullable(ref('DateTime')),
  state: en(CREDENTIAL_STATES, 'Read at the time of the call ([VSA-ADM-WAL-3]).'),
  presentation: en(PRESENTATION_VALUES),
  exchangeId: nullable(ref('ExchangeId')),
  receivedAt: ref('DateTime'),
  replaces: nullable(ref('ExchangeId')),
  replacedBy: nullable(ref('ExchangeId')),
  replacesFrom: nullable(ref('DateTime')),
};
const issuedProps = {
  credentialId: ref('OpaqueId'),
  vsId: ref('RegistryId'),
  holder: obj(undefined, { did: ref('Did') }),
  schemaId,
  exchangeId: nullable(ref('ExchangeId')),
  container: ref('Container'),
  validFrom: nullable(ref('DateTime')),
  validUntil: nullable(ref('DateTime')),
  state: en(ISSUED_STATES),
  revokedAt: nullable(ref('DateTime')),
  replaces: nullable(ref('ExchangeId')),
  replacedBy: nullable(ref('ExchangeId')),
  flowId: nullable(ref('OpaqueId')),
};
const madeProps = {
  presentationId: ref('OpaqueId'),
  vsId: ref('RegistryId'),
  at: ref('DateTime'),
  verifier: party('The verifier, with its identity as resolved then.'),
  schemaIds: arr(schemaId),
  credentialId: nullable(ref('OpaqueId')),
  outcome: en(MADE_OUTCOMES),
  reason: nullable(str('For `REFUSED`: why.')),
  recorded: bool,
  flowId: nullable(ref('OpaqueId')),
};
const receivedProps = {
  presentationId: ref('OpaqueId'),
  vsId: ref('RegistryId'),
  at: ref('DateTime'),
  holder: party('The holder.'),
  schemaId,
  exchangeId: nullable(ref('ExchangeId')),
  outcome: en(RECEIVED_OUTCOMES),
  state: nullable(en(CREDENTIAL_STATES, 'The state of the credential received, as read at the call ([VSA-ADM-WAL-3]).')),
  since: nullable(ref('DateTime')),
  flowId: ref('OpaqueId'),
};
const signInProps = {
  wallet: bool,
  identityProvider: nullable({
    type: 'object', additionalProperties: false, required: ['issuer', 'audience'],
    properties: {
      issuer: ref('HttpsUrl'),
      audience: { type: 'string' },
      requiredClaims: anyObject('One member per claim that a token must carry, with its value ([VSA-ADM-OIDC-1]).'),
      subjectClaim: str('The claim that identifies the person. Default `sub` ([VSA-ADM-OIDC-3]).'),
      allowedOrigins: arr({ type: 'string' }, { description: 'The origins of cross-origin calls ([VSA-ADM-OIDC-4]).' }),
    },
  }),
};
const policyProps = {
  acceptOffersFrom: arr({ type: 'object', additionalProperties: false, required: ['issuer', 'schemaIds'], properties: { issuer: ref('Did'), schemaIds: arr(schemaId) } }),
  autoIssue: arr({ type: 'object', additionalProperties: false, required: ['schemaId'], properties: { schemaId } }),
  presentationRetention: ref('Duration'),
  offerValidity: ref('Duration'),
};
const notificationProps = {
  webhook: nullable({ type: 'object', additionalProperties: false, required: ['url', 'secret'], properties: { url: ref('HttpsUrl'), secret: { type: 'string' } } }),
  events: arr(str('An event type of [VSA-ADM-REC-3] or of [VSA-APP-EVT-1].')),
  expiryWarning: ref('Duration'),
};
const openidProps = {
  enabled: bool,
  dpopRequired: bool,
  walletAttestationCertificates: arr(ref('PemCertificate')),
  keyAttestationCertificates: arr(ref('PemCertificate')),
};
const offerRoleProps = {
  fees: anyObject('The fees: validation, issuance, verification ([VSA-PUB-OBS-2]).'),
  validityPeriod: {},
  prerequisites: arr(obj(undefined, { label: { type: 'string' }, url: ref('HttpsUrl') })),
  requested: arr(obj(undefined, { label: { type: 'string' }, description: { type: 'string' }, required: bool })),
  steps: arr(obj(undefined, { label: { type: 'string' }, onValidatorSite: bool })),
  instructions: str('Text or Markdown.'),
};
const informationRequest = input('The data of the action `request-information`.', ['text'], {
  text: { type: 'string' }, schemaIds: arr(schemaId), url: ref('HttpsUrl'), urlExpiresAt: ref('DateTime'),
});
const actionData = (action, data) => ({ if: { properties: { action: { const: action } }, required: ['action'] }, then: { required: ['data'], properties: { data } } });

const admin = {
  ...common,
  DigestSri: str('A digest in the Subresource Integrity form.', { pattern: '^sha(256|384|512)-[A-Za-z0-9+/]+={0,2}$', maxLength: 256 }),
  Base64: str('A value in base64.', { pattern: '^[A-Za-z0-9+/]+={0,2}$' }),
  SchemaId: str('A credential schema, by its identifier ([VSA-CFG-ENV-3]).', { maxLength: 256 }),
  ExchangeId: str('The `exchange_id` of an issuance or of a presentation ([VSA-CHAN-6]).', { maxLength: 128 }),
  Version: str('The version of an object. It changes at every change of the object.', { maxLength: 128 }),
  Container: str('A container of [VSA-VTI-CONT].'),
  PemCertificate: str('An X.509 certificate in PEM form ([VSA-PUB-OID-4]).', { pattern: '^-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\\s]+-----END CERTIFICATE-----\\s*$' }),
  Problem: {
    type: 'object', description: 'An error, as a problem details object ([VSA-ADM-CONV-4], [VSP-ERR-1]).',
    required: ['type', 'status', 'title', 'detail'],
    properties: {
      type: en(ADMIN_ERRORS.map((c) => `urn:verana:vsa:error:${c}`)),
      status: { type: 'integer', minimum: 400, maximum: 599 },
      title: { type: 'string' },
      detail: { type: 'string' },
      violations: arr(obj(undefined, { path: str('A JSON Pointer to the field in the request body.'), message: { type: 'string' } }), { description: 'For `invalid-content`.' }),
      state: str('For `state-conflict`: the state of the flow, the task or the setting.'),
      reason: str('For `not-allowed`: why.'),
    },
  },
  Author: obj('The author of an act ([VSA-ADM-REC-1]).', { kind: en(AUTHOR_KINDS), id: nullable({ type: 'string' }) }),

  // ---- descriptor
  SignInSummary: obj('The ways of signing in of a tenant, in the descriptor.', {
    wallet: bool,
    identityProvider: nullable(obj(undefined, { issuer: ref('HttpsUrl'), audience: { type: 'string' } })),
  }),
  Descriptor: obj('The descriptor of an address ([VSA-ADM-DESC-1]).', {
    apiVersion: str('`5.<minor>`.', { pattern: '^5\\.[0-9]+$' }),
    chainId: { type: 'string' },
    vprId: { type: 'string' },
    audience: ref('HttpsUrl'),
    services: arr(obj(undefined, {
      vsId: ref('RegistryId'), vid: ref('Did'),
      formerVids: arr(ref('Did'), { description: 'The identifiers within their transition window.' }),
      corporationId: ref('RegistryId'), signIn: ref('SignInSummary'),
    }), { minItems: 1, maxItems: 1 }),
    flowTypes: arr(en(FLOW_TYPES)),
    startable: arr(en(STARTABLE)),
    taskKinds: arr(en(TASK_KINDS)),
    documents: obj(undefined, { maxSize: int(1), mediaTypes: arr({ type: 'string' }) }),
    limits: obj(undefined, { requestsPerMinute: int(1) }),
    eventStream: bool,
    containers: arr(ref('Container')),
  }),

  // ---- wallet login
  ChallengeRequest: input('The body of **createChallenge** ([VSA-ADM-AUTH-2]).', ['account', 'corporationId'], { account: ref('Account'), corporationId: ref('RegistryId') }),
  Challenge: obj('The answer of **createChallenge**.', { nonce: ref('OpaqueId'), expiresAt: ref('DateTime'), audience: ref('HttpsUrl') }),
  TokenRequest: input('The body of **createToken** ([VSA-ADM-AUTH-3]).', ['account', 'pubKey', 'signature', 'nonce'], {
    account: ref('Account'), pubKey: ref('Base64'), signature: ref('Base64'), nonce: ref('OpaqueId'),
  }),
  Access: obj('What the account of a session is for its Corporation ([VSA-ADM-AUTH-5]).', {
    corporationId: ref('RegistryId'),
    member: bool,
    delegate: nullable(obj(undefined, { msgTypes: arr({ type: 'string' }), expiresAt: nullable(ref('DateTime')), acceptanceStatus: { type: 'string' } })),
    vsIds: arr(ref('RegistryId')),
    configure: bool,
  }),
  Token: obj('The answer of **createToken**.', { token: ref('OpaqueId'), expiresAt: ref('DateTime'), access: ref('Access') }),
  Session: obj('The answer of **getSession** ([VSA-ADM-AUTH-7]).', { account: ref('Account'), expiresAt: ref('DateTime'), access: ref('Access') }),

  // ---- flows
  Peer: {
    description: 'The peer of a flow ([VSA-ADM-FLOW-1]).',
    anyOf: [
      { type: 'object', required: ['did'], properties: { did: ref('Did') } },
      { type: 'object', required: ['kind', 'credential'], properties: { kind: { const: 'USER_AGENT' }, credential: anyObject('The summary of its User Agent credential.') } },
      { type: 'object', required: ['kind'], properties: { kind: { const: 'WALLET' } } },
    ],
  },
  Step: obj('A step of a flow ([VSA-ADM-FLOW-3]).', {
    key: en(STEP_KEYS), state: en(STEP_STATES), startedAt: nullable(ref('DateTime')), endedAt: nullable(ref('DateTime')),
  }),
  Link: obj('What a peer opens to join a flow started without a peer ([VSA-APP-FLOW-1]).', {
    kind: en(['INVITATION', 'OPENID4VCI', 'OPENID4VP']), invitationId: nullable(ref('OpaqueId')), url: { type: 'string' }, expiresAt: ref('DateTime'),
  }),
  Block: obj('Why a flow is blocked ([VSA-ADM-BLOCK-1]).', {
    reason: en(BLOCK_REASONS),
    detail: { type: 'string' },
    retries: bool,
    nextRetryAt: nullable(ref('DateTime')),
    data: anyObject('The members that [VSA-ADM-BLOCK-1] names for the reason.'),
  }),
  TimelineItem: obj('A message or a transaction of a flow.', {
    at: ref('DateTime'),
    kind: en(['MESSAGE', 'TRANSACTION']),
    direction: en(['IN', 'OUT']),
    name: { type: 'string' },
    summary: nullable({ type: 'string' }),
    txHash: nullable({ type: 'string' }),
    outcome: nullable({ type: 'string' }),
    actor: nullable(ref('Author')),
  }),
  Offer: input('An offer ([VSA-ADM-FLOW-8], [VSA-ADM-TASK-6]).', ['claims'], {
    claims, validUntil: ref('DateTime'), comment: { type: 'string' }, summaryDocumentId: ref('OpaqueId'), replaces: ref('ExchangeId'),
  }),
  OutcomeItem: {
    type: 'object', description: 'One item of the outcome of a presentation request ([VSA-ADM-FLOW-15]).',
    required: ['schemaId', 'result'],
    properties: {
      schemaId,
      exchangeId: ref('ExchangeId'),
      result: en(['PRESENTED', 'INVALID', 'NO_LONGER_AVAILABLE', 'NO_ANSWER']),
      disclosed: anyObject('The claims disclosed, for `PRESENTED`.'),
    },
  },
  FlowData: {
    type: 'object', description: 'What was exchanged in a flow, as the role may see it ([VSA-ADM-FLOW-1]).',
    properties: {
      claims: nullable(claims),
      documents: arr(ref('Document')),
      presentations: arr(obj(undefined, { schemaId, issuer: ref('Did'), claims })),
      offer: nullable(anyObject('The offer, with the members of [VSA-ADM-TASK-6].')),
      outcome: arr(ref('OutcomeItem')),
      summaryDocumentId: nullable(ref('OpaqueId')),
    },
  },
  TaskSummary: obj('A task, as an item of a list ([VSA-ADM-TASK-1], [VSA-ADM-TASK-4]).', taskSummaryProps),
  Task: extend('TaskSummary', 'A task ([VSA-ADM-TASK-1]).', { data: anyObject('What a person needs to decide, as [VSA-ADM-TASK-2] states for the kind.') }),
  FlowSummary: obj('A flow, as an item of a list ([VSA-ADM-FLOW-4]).', flowSummaryProps),
  Flow: extend('FlowSummary', 'A flow in full ([VSA-ADM-FLOW-1], [VSA-ADM-FLOW-6]).', {
    tasks: arr(ref('Task')), timeline: arr(ref('TimelineItem')), data: ref('FlowData'),
  }),
  FlowList: list('FlowSummary', 'The answer of **listFlows**.'),
  FlowCount: obj('The answer of **countFlows** ([VSA-ADM-FLOW-5]).', {
    total: int(), byStatus: { type: 'object', propertyNames: { enum: FLOW_STATUS }, additionalProperties: int() },
  }),
  RequestCredentialRequest: input('The body of **requestCredential** ([VSA-ADM-FLOW-7]).', ['vsId', 'issuer', 'schemaId'], {
    vsId: ref('RegistryId'), issuer: ref('Did'), schemaId, claims,
    documentIds: arr(ref('OpaqueId')), credentialIds: arr(ref('OpaqueId')), replaces: ref('ExchangeId'), reference: ref('OpaqueId'),
  }),
  OfferCredentialRequest: input('The body of **offerCredential** ([VSA-ADM-FLOW-8]).', ['vsId', 'peer', 'schemaId'], {
    vsId: ref('RegistryId'), peer: ref('Did'), schemaId, reference: ref('OpaqueId'), offer: ref('Offer'),
  }),
  RequestPresentationRequest: input('The body of **requestPresentation** ([VSA-ADM-FLOW-9]).', ['vsId', 'peer', 'requests'], {
    vsId: ref('RegistryId'),
    peer: ref('Did'),
    requests: arr(input(undefined, ['schemaId', 'anchored'], {
      schemaId, anchored: bool, claims: arr({ type: 'string' }, { uniqueItems: true }), max: int(1),
    }), { minItems: 1 }),
    purpose: { type: 'string' },
    reference: ref('OpaqueId'),
  }),
  ReportTransactionRequest: input('The body of **reportTransaction** ([VSA-ADM-FLOW-11]).', ['txHash'], { txHash: { type: 'string' } }),

  // ---- tasks
  TaskList: list('TaskSummary', 'The answer of **listTasks**.'),
  TaskCount: obj('The answer of **countTasks** ([VSA-ADM-TASK-4]).', { total: int(), actionable: int() }),
  TaskAction: {
    type: 'object', description: 'The body of **submitTask** ([VSA-ADM-TASK-6]). The kind of the task decides which actions it accepts.',
    additionalProperties: false, required: ['action', 'version'],
    properties: { action: en(TASK_ACTIONS), version: ref('Version'), data: anyObject() },
    allOf: [
      actionData('send', input(undefined, [], { claims, documentIds: arr(ref('OpaqueId')), credentialIds: arr(ref('OpaqueId')) })),
      actionData('request-information', informationRequest),
      actionData('validate', {
        type: 'object', additionalProperties: false,
        required: ['validationFees', 'issuanceFees', 'verificationFees', 'issuanceFeeDiscount', 'verificationFeeDiscount'],
        properties: {
          validationFees: {}, issuanceFees: {}, verificationFees: {}, issuanceFeeDiscount: {}, verificationFeeDiscount: {},
          effectiveUntil: ref('DateTime'), summaryDocumentId: ref('OpaqueId'),
        },
      }),
      actionData('report-transaction', input(undefined, ['txHash'], { txHash: { type: 'string' } })),
      actionData('offer', ref('Offer')),
      actionData('approve', input(undefined, ['selection'], {
        selection: arr(input(undefined, ['schemaId', 'credentialIds'], { schemaId, credentialIds: arr(ref('OpaqueId')) })),
      })),
      {
        if: { properties: { action: { const: 'refuse' } }, required: ['action'] },
        then: { properties: { data: input('For an `ISSUANCE_REVIEW` task, `reason` is required.', [], { reason: en(['invalid-schema', 'invalid-claims', 'silent']), comment: { type: 'string' } }) } },
      },
    ],
  },

  // ---- documents
  Document: obj('A document of a flow ([VSA-ADM-DOC-1]).', {
    documentId: ref('OpaqueId'), flowId: ref('OpaqueId'), name: { type: 'string' }, mediaType: { type: 'string' }, size: int(),
    digestSri: ref('DigestSri'), direction: en(['OUT', 'IN']), round: nullable({ type: 'string' }), createdAt: ref('DateTime'),
  }),
  DocumentList: list('Document', 'The answer of **listDocuments**.'),

  // ---- the service and its credentials
  Service: obj('The answer of **getService** ([VSA-ADM-WAL-1]).', {
    vsId: ref('RegistryId'),
    vid: ref('Did'),
    nextVid: { ...nullable(ref('Did')), description: 'The next identifier of the tenant ([VSA-LIFE-ROT-1]).' },
    corporationId: ref('RegistryId'),
    condition: en(CONDITIONS),
    serviceCredential: {
      anyOf: [
        obj(undefined, { exchangeId: ref('ExchangeId'), issuer: ref('Did'), issuedAt: ref('DateTime'), validUntil: nullable(ref('DateTime')) }),
        obj(undefined, { blocked: str('`CLAIMS` ([VSA-LIFE-TEN-4]) or a reason of [VSA-ADM-BLOCK-1].') }),
      ],
    },
    identityCredential: nullable(obj(undefined, {
      credentialId: ref('OpaqueId'), schemaId, validUntil: nullable(ref('DateTime')), replacementHeld: bool,
    })),
    published: arr(anyObject('A `LinkedVerifiablePresentation` entry of the DID Document.')),
    counts: obj(undefined, { credentials: int(), openTasks: int(), blockedFlows: int() }),
  }),
  Credential: obj('A credential that the tenant holds ([VSA-ADM-WAL-2]).', credentialProps),
  CredentialDetail: extend('Credential', 'The answer of **getCredential** ([VSA-ADM-WAL-4]).', {
    claims,
    issuance: obj(undefined, { exchangeId: nullable(ref('ExchangeId')), recordedAt: nullable(ref('DateTime')), digest: nullable({ type: 'string' }) }),
    requesters: anyObject('Who may request the credential under its schema: the presentation mode and the holders of accreditations.'),
    presentedCount: int(),
    period: ref('Duration'),
  }),
  CredentialList: list('Credential', 'The answer of **listCredentials**.'),

  // ---- presentations
  PresentationMade: obj('A presentation request that the tenant received ([VSA-ADM-PRES-1]).', madeProps),
  PresentationMadeDetail: extend('PresentationMade', 'The answer of **getPresentationMade** ([VSA-ADM-PRES-2]).', {
    disclosed: nullable(anyObject('The claims disclosed.')), purpose: nullable({ type: 'string' }),
  }),
  PresentationMadeList: list('PresentationMade', 'The answer of **listPresentationsMade**.'),
  PresentationReceived: obj('One item of the outcome of a request that the tenant sent ([VSA-ADM-PRES-3]).', receivedProps),
  PresentationReceivedDetail: extend('PresentationReceived',
    'The answer of **getPresentationReceived** ([VSA-ADM-PRES-4]). An entry whose `outcome` is `INVALID` carries no `claims`.', {
      checks: arr(obj(undefined, { check: en(CHECKS), result: { type: 'string' }, at: ref('DateTime') })),
      claims,
    }, ['checks']),
  PresentationReceivedList: list('PresentationReceived', 'The answer of **listPresentationsReceived**.'),
  PresentationEvidence: obj('The answer of **getPresentationEvidence** ([VSA-ADM-PRES-5]).', {
    presentation: { description: 'The presentation, as signed.' },
    exchangeId: nullable(ref('ExchangeId')),
    txHash: nullable({ type: 'string' }),
    digest: nullable({ type: 'string' }),
  }),

  // ---- credentials issued
  IssuedCredential: obj('A credential that the tenant issued ([VSA-ADM-ISSUED-1]).', issuedProps),
  IssuedCredentialDetail: extend('IssuedCredential', 'The answer of **getIssuedCredential** ([VSA-ADM-ISSUED-2]).', { claims }),
  IssuedCredentialList: list('IssuedCredential', 'The answer of **listIssuedCredentials**.'),
  RevokeRequest: input('The body of **revokeIssuedCredential** ([VSA-ADM-ISSUED-3]).', [], { reason: { type: 'string' } }),

  // ---- settings
  SignInSettings: obj('The sign-in settings ([VSA-ADM-SET-2]).', { ...signInProps, ...settingsMeta }),
  SignInSettingsInput: input('The body of **setSignInSettings**.', ['wallet', 'identityProvider'], signInProps),
  ServiceCredentialClaims: obj('The Service credential claims ([VSA-ADM-SET-3]).', {
    claims: nullable(claims),
    credential: nullable({
      anyOf: [
        obj(undefined, { exchangeId: ref('ExchangeId'), issuer: ref('Did'), issuedAt: ref('DateTime') }),
        obj(undefined, { blocked: { type: 'string' } }),
      ],
    }),
    ...settingsMeta,
  }),
  ServiceCredentialClaimsInput: input('The body of **setServiceCredentialClaims**.', ['claims'], { claims }),
  Policy: obj('The policy of a tenant ([VSA-ADM-SET-4]).', { ...policyProps, ...settingsMeta }),
  PolicyInput: input('The body of **setPolicy**.', Object.keys(policyProps), policyProps),
  OnboardingOfferInput: {
    type: 'object', description: 'The body of **setOnboardingOffer** ([VSA-ADM-SET-5], [VSA-PUB-OBS-2]). The specification names the members of each role and gives no closed form for the object that holds the roles.',
    required: ['schemaId'],
    properties: {
      schemaId,
      branding: { type: 'object', additionalProperties: false, properties: { name: { type: 'string' }, logoUri: ref('HttpsUrl') } },
    },
  },
  OnboardingOfferRole: { type: 'object', description: 'What an offer carries per role onboarded ([VSA-PUB-OBS-2]).', properties: offerRoleProps },
  OnboardingOffer: {
    type: 'object', description: 'An onboarding offer ([VSA-ADM-SET-5]): the body of **setOnboardingOffer**, with what the agent sets.',
    required: ['schemaId', 'updatedAt', 'updatedBy'],
    properties: { schemaId, branding: anyObject(), ...settingsMeta },
  },
  ServiceEntry: obj('A service entry that the owner declares ([VSA-ADM-SET-6]).', {
    entryId: ref('OpaqueId'), type: { type: 'string' },
    serviceEndpoint: { description: 'A URL or an object, as the type defines.', anyOf: [{ type: 'string' }, { type: 'object' }] },
    createdAt: ref('DateTime'),
  }),
  ServiceEntryList: list('ServiceEntry', 'The answer of **listServiceEntries**.'),
  ServiceEntryInput: input('The body of **addServiceEntry**.', ['type', 'serviceEndpoint'], {
    type: { type: 'string' }, serviceEndpoint: { anyOf: [{ type: 'string' }, { type: 'object' }] },
  }),
  NotificationSettings: obj('The notification settings ([VSA-ADM-SET-7]).', { ...notificationProps, ...settingsMeta }),
  NotificationSettingsInput: input('The body of **setNotificationSettings**.', Object.keys(notificationProps), notificationProps),
  ApplicationKey: obj('An application key, without its value ([VSA-ADM-SET-8]).', {
    keyId: ref('OpaqueId'), label: nullable({ type: 'string' }), createdAt: ref('DateTime'), lastUsedAt: nullable(ref('DateTime')),
  }),
  ApplicationKeyList: list('ApplicationKey', 'The answer of **listApplicationKeys**.'),
  ApplicationKeyInput: input('The body of **createApplicationKey**.', [], { label: { type: 'string' } }),
  ApplicationKeyCreated: extend('ApplicationKey', 'The answer of **createApplicationKey**: the key object with `key`, given one time.', { key: { type: 'string' } }),
  Openid4vcSettings: obj('The OpenID4VC settings ([VSA-ADM-SET-9]).', { ...openidProps, ...settingsMeta }),
  Openid4vcSettingsInput: input('The body of **setOpenid4vcSettings**.', ['enabled'], openidProps),

  // ---- acts and events
  Act: obj('An act ([VSA-ADM-REC-1]).', {
    actId: ref('OpaqueId'), vsId: ref('RegistryId'), at: ref('DateTime'), action: str('The name of the call.'),
    target: obj(undefined, { kind: { type: 'string' }, id: { type: 'string' } }), author: ref('Author'),
  }),
  ActList: list('Act', 'The answer of **listActs**.'),
  Event: obj('An event ([VSA-ADM-REC-2]).', {
    position: ref('OpaqueId'), at: ref('DateTime'), vsId: ref('RegistryId'),
    type: str(`One of: ${EVENT_TYPES.join(', ')}. A client ignores a type it does not know.`),
    target: obj(undefined, { kind: { type: 'string' }, id: { type: 'string' } }),
    version: nullable(ref('Version')),
  }),
  Events: obj('The answer of **listEvents** ([VSA-ADM-REC-4]).', {
    items: arr(ref('Event')), nextPosition: nullable(ref('OpaqueId')), reset: bool,
  }),
};

// ---------------------------------------------------------------- checks and output
function checkRefs(name, defs) {
  const seen = new Set();
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node && typeof node === 'object') {
      if (typeof node.$ref === 'string') seen.add(node.$ref.replace('#/$defs/', ''));
      for (const [k, v] of Object.entries(node)) {
        if (v === undefined) throw new Error(`${name}: undefined value at ${k}`);
        walk(v);
      }
    }
  };
  walk(defs);
  for (const r of seen) if (!(r in defs)) throw new Error(`${name}: $ref to ${r}, which is not defined`);
  const unused = Object.keys(defs).filter((k) => !seen.has(k) && /^(DateTime|Duration|RegistryId|Account|Did|OpaqueId|HttpsUrl)$/.test(k));
  for (const k of unused) delete defs[k];
}
function clean(node) {
  if (Array.isArray(node)) return node.map(clean);
  if (node && typeof node === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(node)) if (v !== undefined) o[k] = clean(v);
    return o;
  }
  return node;
}
function write(file, id, title, description, defs) {
  const d = clean(defs);
  checkRefs(file, d);
  const doc = { $schema: 'https://json-schema.org/draft/2020-12/schema', $id: id, title, description, $defs: d };
  const target = path.join(out, 'schemas', file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(doc, null, 2) + '\n');
  console.log(`${file}: ${Object.keys(d).length} definitions`);
}

write('tenancy.schema.json', 'https://verana.io/schemas/v5/vs-agent/tenancy.schema.json',
  'VS Agent v5: objects of the tenant management interface',
  'The shape of every object of [VSA-TEN]. An object that a caller sends refuses an unknown field. An object that the agent returns can carry fields that a later minor version adds.',
  tenancy);
write('admin.schema.json', 'https://verana.io/schemas/v5/vs-agent/admin.schema.json',
  'VS Agent v5: objects of the administration interface',
  'The shape of every object of [VSA-ADM] ([VSA-ADM-CONV-5]). An object that a client sends refuses an unknown field. An object that the agent returns can carry fields that a later minor version adds.',
  admin);
