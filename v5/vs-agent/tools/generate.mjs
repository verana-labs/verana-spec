// Source of the machine-readable files of the VS Agent v5 Specification ([VSA-ADM-CONV-5], [VSA-ADM-CONV-6]):
// schemas/admin.schema.json, schemas/tenancy.schema.json, schemas/application.schema.json,
// openapi.json and examples/*.json.
// These files are generated: change this script, not the files, then run
//   node tools/generate.mjs .
//   node tools/check.mjs .
// from v5/vs-agent. It needs Node.js 20 or later and no package.
// tools/check.mjs compares the generated files with the tables of spec.md.
// The examples are valid against the schemas; check them again with any JSON Schema 2020-12 validator
// after a change (examples/index.json names the schema file and the definition of each example).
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
  'tenant.next-identifier', 'tenant.identifier-discarded', 'tenant.rotated', 'tenant.vs-account', 'tenant.identifier-lost', 'tenant.identifier-restored', 'installation.health', 'installation.accepting'];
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
    type: 'object', description: 'An error, as a problem details object ([VSA-TEN-CONV-3], [VSP-ERR-1]).',
    required: ['type', 'status', 'title', 'detail'],
    properties: {
      type: en(TENANCY_ERRORS.map((c) => `urn:verana:vsa:error:${c}`)),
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
    healthy: { ...bool, description: 'Whether the installation can serve each tenant that it holds ([VSA-TEN-INST-2]).' },
    openPaths: arr({ type: 'string' }, { description: 'The open paths of a tenant ([VSA-PUB-OPEN-1]).' }),
    position: nullable(ref('OpaqueId')),
    eventStream: { ...bool, description: 'Whether the stream of facts is served ([VSA-TEN-FACTS-3]).' },
    containers: arr(str('A container of [VSA-VTI-CONT].')),
  }),
  NextIdentifier: obj('The next identifier of a tenant ([VSA-LIFE-ROT-1]).', {
    did: ref('Did'),
    host: ref('Host'),
    name: nullable(ref('Name')),
  }),
  FormerIdentifier: obj('A former identifier that a tenant keeps ([VSA-LIFE-ROT-1], [VSA-TEN-OPS-15]).', {
    did: ref('Did'),
    host: ref('Host'),
    name: nullable(ref('Name')),
    transitionUntil: { ...ref('DateTime'), description: 'The end of the transition window of the identifier.' },
  }),
  Tenant: obj('A tenant ([VSA-TEN-OPS-1]).', {
    tenantId: ref('OpaqueId'),
    corporationId: ref('RegistryId'),
    host: ref('Host'),
    name: nullable(ref('Name')),
    condition: ref('Condition'),
    did: nullable(ref('Did')),
    vsAccount: nullable(ref('Account')),
    nextVsAccount: { ...nullable(ref('Account')), description: 'The next VS account ([VSA-OVR-TEN-7]).' },
    vsId: nullable(ref('RegistryId')),
    providerEntry: nullable(str('The DID URL of the provider entry given at activation ([VSA-TEN-OPS-5]).')),
    failure: { description: 'Why a preparation failed, or `null`. The specification gives no closed form for it.' },
    exportedAt: nullable(ref('DateTime')),
    importedAt: nullable(ref('DateTime')),
    address: nullable(ref('HttpsUrl')),
    nextIdentifier: nullable(ref('NextIdentifier')),
    formerIdentifiers: arr(ref('FormerIdentifier')),
    schemaHosts: arr(ref('Host'), { description: 'The hosts that the tenant keeps for the addresses of [VSA-PUB-VT-5].' }),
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
    items: arr(ref('Fact')),
    position: { ...nullable(ref('OpaqueId')), description: 'The position to give as `after` at the next call ([VSP-EVT-3]).' },
    reset: bool,
  }),
};

// ---------------------------------------------------------------- administration
const ADMIN_ERRORS = ['invalid-request', 'unauthenticated', 'signature-invalid', 'not-admitted', 'not-allowed', 'sign-in-off', 'not-found', 'state-conflict',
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
const MADE_OUTCOMES = ['PRESENTED', 'DECLINED', 'NOT_AUTHORIZED', 'NOTHING_TO_PRESENT'];
const RECEIVED_OUTCOMES = ['PRESENTED', 'INVALID', 'NO_LONGER_AVAILABLE', 'NO_ANSWER'];
const CHECKS = ['SIGNATURE', 'ISSUER_AUTHORIZED_AT_ISSUANCE', 'ISSUER_VERIFIED', 'NOT_REVOKED', 'WITHIN_VALIDITY', 'HOLDER_BINDING', 'ANCHORED', 'VTJSC', 'SCHEMA_CONFORMANCE', 'HOLDER_ENTRY'];
const EVENT_TYPES = ['flow.created', 'flow.changed', 'flow.ended', 'task.opened', 'task.closed', 'credential.received', 'credential.state',
  'credential.expiring', 'credential.issued', 'credential.revoked', 'credential.published', 'presentation.made', 'presentation.received',
  'settings.changed', 'service.condition', 'service.identifier', 'service.key', 'service.account', 'service.import'];
const TASK_REASONS = ['MESSAGE_TYPE', 'PERSON'];
const ACCESS_SCOPES = ['FULL', 'SIGN_IN'];
const ACCEPTANCE = ['CURRENT', 'GRACE'];
const IMPORT_STATUS = ['NONE', 'PENDING', 'APPLIED'];
const KEY_TYPES = ['Ed25519', 'P-256', 'ML-DSA-44', 'ML-DSA-65'];
const OFFER_ROLES = ['ISSUER', 'VERIFIER', 'ISSUER_GRANTOR', 'VERIFIER_GRANTOR', 'HOLDER'];
const TIMELINE_OUTCOMES = ['SUCCESS', 'FAILED'];
const AUTHOR_KINDS = ['ACCOUNT', 'PERSON', 'APPLICATION', 'AGENT'];

const claims = anyObject('Claims, as the JSON Schema of the credential schema defines them ([VSA-ADM-TASK-3]).');
const schemaId = ref('SchemaId');
const identity = { description: 'The names that trust resolution gave, with its `trusted` value ([VSA-VPR-READ-4]). The specification gives no closed form for it.' };
const CHECK_RESULTS = ['PASSED', 'FAILED', 'NOT_APPLICABLE'];
// A peer of a record: a service, with its identity as resolved then, or a peer that has no identifier ([VSA-ADM-FLOW-1]).
const userAgentPeer = { type: 'object', required: ['kind', 'credential'], properties: { kind: { const: 'USER_AGENT' }, credential: anyObject('The summary of its User Agent credential.') } };
const walletPeer = { type: 'object', required: ['kind'], properties: { kind: { const: 'WALLET' } } };
const party = (what, ...others) => ({ description: what, anyOf: [obj(undefined, { did: ref('Did'), identity }), ...others] });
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
  reason: nullable(en(TASK_REASONS, 'Why the caller cannot act, when `canAct` is false ([VSA-ADM-TASK-1]).')),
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
};
const issuedProps = {
  credentialId: ref('OpaqueId'),
  vsId: ref('RegistryId'),
  holder: ref('Peer'),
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
  revocation: nullable(obj('A revocation that waits for its transaction ([VSA-VPR-TX-10]).', { requestedAt: ref('DateTime'), block: nullable(ref('Block')) })),
};
const madeProps = {
  presentationId: ref('OpaqueId'),
  vsId: ref('RegistryId'),
  at: ref('DateTime'),
  verifier: party('The verifier: a service, with its identity as resolved then, or a user agent.', userAgentPeer),
  flowId: nullable(ref('OpaqueId')),
  items: arr(ref('PresentationMadeItem'), { description: 'One item per schema requested.' }),
};
const madeItemProps = {
  schemaId,
  outcome: en(MADE_OUTCOMES),
  credentialIds: arr(ref('OpaqueId')),
  recorded: bool,
};
const receivedProps = {
  presentationId: ref('OpaqueId'),
  vsId: ref('RegistryId'),
  at: ref('DateTime'),
  holder: party('The holder: a service, with its identity as resolved then, a user agent, or a wallet.', userAgentPeer, walletPeer),
  schemaId,
  exchangeId: nullable(ref('ExchangeId')),
  outcome: en(RECEIVED_OUTCOMES),
  state: nullable(en(CREDENTIAL_STATES, 'The state of the credential received, as read at the call ([VSA-ADM-WAL-3]).')),
  since: nullable(ref('DateTime')),
  flowId: ref('OpaqueId'),
};
// A nested object of a setting: closed in a body that a client sends, open in an answer ([VSA-ADM-CONV-5]).
const nested = (closed, required, properties) => ({ type: 'object', ...(closed ? { additionalProperties: false } : {}), required, properties });
const signInProps = (closed) => ({
  wallet: bool,
  identityProvider: nullable(nested(closed, ['issuer', 'audience'], {
    issuer: ref('HttpsUrl'),
    audience: { type: 'string' },
    requiredClaims: anyObject('One member per claim that a token must carry, with its value ([VSA-ADM-OIDC-1]).'),
    subjectClaim: str('The claim that identifies the person. Default `sub` ([VSA-ADM-OIDC-3]).'),
    allowedOrigins: arr({ type: 'string' }, { description: 'The origins of cross-origin calls ([VSA-ADM-OIDC-4]).' }),
  })),
});
const policyProps = (closed) => ({
  acceptOffersFrom: arr(nested(closed, ['issuer', 'schemaIds'], { issuer: ref('Did'), schemaIds: arr(schemaId) })),
  autoIssue: arr(nested(closed, ['schemaId'], { schemaId })),
  presentationRetention: ref('Duration'),
  offerValidity: ref('Duration'),
  requestValidity: ref('Duration'),
});
const notificationProps = (closed) => ({
  webhook: nullable(nested(closed, ['url', 'secret'], { url: ref('HttpsUrl'), secret: { type: 'string', minLength: 32 } })),
  events: arr(str('An event type of [VSA-ADM-REC-3] or of [VSA-APP-EVT-1].')),
  expiryWarning: ref('Duration'),
});
const openidProps = {
  enabled: bool,
  schemaIds: arr(schemaId, { description: 'The `PERSON` schemas of the capability ([VSA-VTI-OID-1]).' }),
  dpopRequired: bool,
  walletAttestationCertificates: arr(ref('PemCertificate')),
  keyAttestationCertificates: arr(ref('PemCertificate')),
};
const offerRoleProps = (closed) => ({
  role: en(OFFER_ROLES),
  fees: nested(closed, [], { validation: {}, issuance: {}, verification: {} }),
  validityPeriod: {},
  prerequisites: arr(nested(closed, ['label', 'url'], { label: { type: 'string' }, url: ref('HttpsUrl') })),
  requested: arr(nested(closed, ['label', 'description', 'required'], { label: { type: 'string' }, description: { type: 'string' }, required: bool })),
  steps: arr(nested(closed, ['label', 'onValidatorSite'], { label: { type: 'string' }, onValidatorSite: bool })),
  instructions: str('Text or Markdown.'),
});
const branding = (closed) => nested(closed, [], { name: { type: 'string' }, logoUri: ref('HttpsUrl') });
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
  Access: obj('What the account of a session is for its Corporation ([VSA-ADM-AUTH-5]). The first five members are those of [VSP-AUTH-8].', {
    account: ref('Account'),
    corporationId: ref('RegistryId'),
    member: bool,
    delegate: bool,
    msgTypes: arr({ type: 'string' }),
    delegation: nullable(obj('For a delegate.', { expiresAt: nullable(ref('DateTime')), acceptanceStatus: en(ACCEPTANCE) })),
    vsIds: arr(ref('RegistryId')),
    configure: bool,
    scope: en(ACCESS_SCOPES, '`SIGN_IN` while the wallet login is switched off ([VSA-ADM-AUTH-9]).'),
  }),
  Token: obj('The answer of **createToken**.', { token: ref('OpaqueId'), expiresAt: ref('DateTime'), access: ref('Access') }),
  Session: obj('The answer of **getSession** ([VSA-ADM-AUTH-7]).', { expiresAt: ref('DateTime'), access: ref('Access') }),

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
    outcome: nullable(en(TIMELINE_OUTCOMES)),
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
  FlowData: obj('What was exchanged in a flow, as the role may see it ([VSA-ADM-FLOW-1]).', {
    claims: nullable(claims),
    documents: arr(ref('Document')),
    presentations: arr(obj(undefined, { schemaId, issuer: ref('Did'), claims })),
    offer: nullable(anyObject('The offer, with the members of [VSA-ADM-TASK-6].')),
    outcome: arr(ref('OutcomeItem')),
    summaryDocumentId: nullable(ref('OpaqueId')),
  }),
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
    type: 'object', description: 'The body of **submitTask** ([VSA-ADM-TASK-6]). The schema does not see the kind of the task: the agent applies the table of [VSA-ADM-TASK-6] for the kind, which decides the actions that the task accepts and the members that an action requires.',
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
        then: { properties: { data: input('`reason` is required for an `ISSUANCE_REVIEW` task, and belongs to that kind only.', [], { reason: en(['invalid-schema', 'invalid-claims', 'silent']), comment: { type: 'string' } }) } },
      },
    ],
  },

  // ---- documents
  Document: obj('A document ([VSA-ADM-DOC-1]).', {
    documentId: ref('OpaqueId'), flowId: nullable(ref('OpaqueId')), name: { type: 'string' }, mediaType: { type: 'string' }, size: int(),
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
        obj(undefined, { blocked: en(['CLAIMS', ...BLOCK_REASONS], '`CLAIMS` while the claims are not set, or a reason of [VSA-ADM-BLOCK-1].') }),
      ],
    },
    identityCredential: nullable(obj(undefined, {
      credentialId: ref('OpaqueId'), schemaId, validUntil: nullable(ref('DateTime')), replacementHeld: bool,
    })),
    published: arr(anyObject('A `LinkedVerifiablePresentation` entry of the DID Document.')),
    resolver: { ...nullable(ref('Block')), description: 'Why the agent cannot send a Trigger Resolver ([VSA-VPR-TX-10]).' },
    counts: obj(undefined, { credentials: int(), openTasks: int(), blockedFlows: int() }),
  }),
  Credential: obj('A credential that the tenant holds ([VSA-ADM-WAL-2]).', credentialProps),
  CredentialDetail: extend('Credential', 'The answer of **getCredential** ([VSA-ADM-WAL-4]).', {
    claims,
    issuance: obj(undefined, { exchangeId: nullable(ref('ExchangeId')), recordedAt: nullable(ref('DateTime')), digest: nullable({ type: 'string' }) }),
    requesters: anyObject('Who may request the credential under its schema: the presentation mode and the holders of accreditations.'),
    presentedCount: { ...int(), description: 'Over the `period` of the query.' },
  }),
  CredentialList: list('Credential', 'The answer of **listCredentials**.'),

  // ---- presentations
  PresentationMade: obj('A presentation request that the tenant received ([VSA-ADM-PRES-1]).', madeProps),
  PresentationMadeItem: obj('What a tenant answered for one schema of a request ([VSA-ADM-PRES-1]).', madeItemProps),
  PresentationMadeDetail: obj('The answer of **getPresentationMade** ([VSA-ADM-PRES-2]).', {
    ...madeProps,
    purpose: nullable({ type: 'string' }),
    items: arr(extend('PresentationMadeItem', undefined, { disclosed: nullable(anyObject('The claims disclosed.')) })),
  }),
  PresentationMadeList: list('PresentationMade', 'The answer of **listPresentationsMade**.'),
  PresentationReceived: obj('One item of the outcome of a request that the tenant sent ([VSA-ADM-PRES-3]).', receivedProps),
  PresentationReceivedDetail: extend('PresentationReceived',
    'The answer of **getPresentationReceived** ([VSA-ADM-PRES-4]). An entry whose `outcome` is `INVALID` carries no `claims`.', {
      checks: arr(obj(undefined, { check: en(CHECKS), result: en(CHECK_RESULTS), at: ref('DateTime') })),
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
  SignInSettings: obj('The sign-in settings ([VSA-ADM-SET-2]).', { ...signInProps(false), ...settingsMeta }),
  SignInSettingsInput: input('The body of **setSignInSettings**.', ['wallet', 'identityProvider'], signInProps(true)),
  ServiceCredentialClaims: obj('The Service credential claims ([VSA-ADM-SET-3]).', {
    claims: nullable(claims),
    credential: nullable({
      anyOf: [
        obj(undefined, { exchangeId: ref('ExchangeId'), issuer: ref('Did'), issuedAt: ref('DateTime') }),
        obj(undefined, { blocked: en(['CLAIMS', ...BLOCK_REASONS]) }),
      ],
    }),
    ...settingsMeta,
  }),
  ServiceCredentialClaimsInput: input('The body of **setServiceCredentialClaims**.', ['claims'], { claims }),
  Policy: obj('The policy of a tenant ([VSA-ADM-SET-4]).', { ...policyProps(false), ...settingsMeta }),
  PolicyInput: input('The body of **setPolicy**. A member that the body omits takes its default ([VSA-ADM-SET-1]).', [], policyProps(true)),
  OnboardingOfferInput: input('The body of **setOnboardingOffer** ([VSA-ADM-SET-5], [VSA-PUB-OBS-2]).', ['schemaId', 'roles'], {
    schemaId, branding: branding(true), roles: arr(ref('OnboardingOfferRoleInput'), { minItems: 1 }),
  }),
  OnboardingOfferRoleInput: input('What an offer carries for one role, as a client sends it ([VSA-PUB-OBS-2]).', ['role'], offerRoleProps(true)),
  OnboardingOfferRole: obj('What an offer carries for one role onboarded ([VSA-PUB-OBS-2]).', offerRoleProps(false)),
  OnboardingOffer: obj('An onboarding offer ([VSA-ADM-SET-5]): the body of **setOnboardingOffer**, with what the agent sets.', {
    schemaId, branding: nullable(branding(false)), roles: arr(ref('OnboardingOfferRole')), ...settingsMeta,
  }),
  OnboardingOfferDescriptor: obj('The public descriptor of an onboarding offer ([VSA-PUB-OBS-2]).', {
    apiVersion: str('`5.<minor>`.', { pattern: '^5\\.[0-9]+$' }),
    chainId: { type: 'string' },
    validatorAccreditationId: ref('RegistryId'),
    schemaId, branding: nullable(branding(false)), roles: arr(ref('OnboardingOfferRole')),
  }),
  ServiceEntry: obj('A service entry that the owner declares ([VSA-ADM-SET-6]).', {
    entryId: ref('OpaqueId'), type: { type: 'string' },
    serviceEndpoint: { description: 'A URL or an object, as the type defines.', anyOf: [{ type: 'string' }, { type: 'object' }] },
    createdAt: ref('DateTime'),
  }),
  ServiceEntryList: list('ServiceEntry', 'The answer of **listServiceEntries**.'),
  ServiceEntryInput: input('The body of **addServiceEntry**.', ['type', 'serviceEndpoint'], {
    type: { type: 'string' }, serviceEndpoint: { anyOf: [{ type: 'string' }, { type: 'object' }] },
  }),
  NotificationSettings: obj('The notification settings ([VSA-ADM-SET-7]).', { ...notificationProps(false), ...settingsMeta }),
  NotificationSettingsInput: input('The body of **setNotificationSettings**. A member that the body omits takes its default ([VSA-ADM-SET-1]).', [], notificationProps(true)),
  ApplicationKey: obj('An application key, without its value ([VSA-ADM-SET-8]).', {
    keyId: ref('OpaqueId'), label: nullable({ type: 'string' }), createdAt: ref('DateTime'), lastUsedAt: nullable(ref('DateTime')),
  }),
  ApplicationKeyList: list('ApplicationKey', 'The answer of **listApplicationKeys**.'),
  ApplicationKeyInput: input('The body of **createApplicationKey**.', [], { label: { type: 'string' } }),
  ApplicationKeyCreated: extend('ApplicationKey', 'The answer of **createApplicationKey**: the key object with `key`, given one time.', { key: { type: 'string' } }),
  Openid4vcSettings: obj('The OpenID4VC settings ([VSA-ADM-SET-9]).', { ...openidProps, ...settingsMeta }),
  Openid4vcSettingsInput: input('The body of **setOpenid4vcSettings**. A member that the body omits takes its default ([VSA-ADM-SET-1]).', [], openidProps),
  ApplicationAccess: obj('The application access settings ([VSA-ADM-SET-13]).', { public: { type: 'boolean' }, ...settingsMeta }),
  ApplicationAccessInput: input('The body of **setApplicationAccess**. A member that the body omits takes its default ([VSA-ADM-SET-1]).', [], { public: { type: 'boolean' } }),
  Import: obj('The import of a tenant ([VSA-ADM-SET-10], [VSA-LIFE-ROT-7]).', {
    status: en(IMPORT_STATUS),
    did: { ...nullable(ref('Did')), description: 'The identifier of the archive.' },
    exportedAt: nullable(ref('DateTime')),
    readAt: nullable(ref('DateTime')),
    appliedAt: nullable(ref('DateTime')),
    content: nullable(obj('What the import does.', {
      credentialsHeld: int(), credentialsIssued: int(),
      toIssueAgain: { ...int(), description: 'The credentials that the tenant will offer again ([VSA-VTI-ISS-10]).' },
      settings: arr(str('The name of a setting that the import will set.')),
    })),
  }),
  Key: obj('A key of a tenant that signs ([VSA-ADM-SET-11], [VSA-VTI-SIG-1]).', {
    keyId: ref('OpaqueId'),
    verificationMethod: str('The DID URL of the verification method.'),
    type: en(KEY_TYPES),
    relationships: arr({ type: 'string' }),
    createdAt: ref('DateTime'),
    revoked: { ...nullable(ref('DateTime')), description: 'The end of the key ([VSA-VTI-SIG-5]).' },
    replacedBy: nullable(ref('OpaqueId')),
  }),
  KeyList: list('Key', 'The answer of **listKeys** and of **endKey**.'),
  VsAccountSettings: obj('The VS accounts of a tenant ([VSA-ADM-SET-12], [VSA-OVR-TEN-7]).', {
    vsAccount: { ...nullable(ref('Account')), description: 'The account that the service entry names.' },
    held: arr(ref('Account'), { description: 'The accounts that the installation holds for the tenant.' }),
    nextVsAccount: nullable(ref('Account')),
  }),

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
    items: arr(ref('Event')),
    position: { ...nullable(ref('OpaqueId')), description: 'The position to give as `after` at the next call ([VSP-EVT-3]).' },
    reset: bool,
  }),
};

// ---------------------------------------------------------------- application
const VERIFICATION = ['PENDING', 'VERIFIED', 'FAILED'];
const INVITATION_STATES = ['CREATED', 'ACCEPTED'];
const APP_EVENT_TYPES = ['channel.opened', 'channel.state', 'invitation.accepted', 'didcomm.basic-messages.message-received',
  'didcomm.receipts.message-receipts-received', 'didcomm.reactions.message-reactions-received', 'didcomm.user-profile.profile-received',
  'didcomm.user-profile.request-profile-received', 'didcomm.media-sharing.share-media-received', 'didcomm.media-sharing.request-media-received',
  'didcomm.calls.call-offer-received', 'didcomm.calls.call-accept-received', 'didcomm.calls.call-reject-received', 'didcomm.calls.call-end-received',
  'didcomm.action-menu.menu-request-received', 'didcomm.action-menu.perform-received', 'didcomm.question-answer.answer-received',
  'didcomm.mrtd.mrz-data-received', 'didcomm.mrtd.emrtd-data-received', 'didcomm.mrtd.problem-report-received',
  'didcomm.discover-features.disclose-received'];
const channelId = ref('OpaqueId');
const send = (call, required, properties) => input(`The body of **${call}** ([VSA-APP-MOD-3]).`, ['channelId', ...required], { channelId, ...properties });
const thread = { type: 'string' };
const goal = { goal: { type: 'string' }, goalCode: { type: 'string' } };
const application = {
  ...common,
  SchemaId: admin.SchemaId,
  ExchangeId: admin.ExchangeId,
  Problem: admin.Problem,
  Peer: admin.Peer,
  Offer: admin.Offer,
  Channel: obj('The trusted channel of a tenant with one peer ([VSA-APP-CHAN-1]).', {
    channelId,
    peer: ref('Peer'),
    state: en(CHANNEL_STATES),
    verification: obj('The peer verification of [VSA-CHAN-2].', { result: en(VERIFICATION), at: nullable(ref('DateTime')) }),
    invitationId: nullable(ref('OpaqueId')),
    createdAt: ref('DateTime'),
    lastMessageAt: nullable(ref('DateTime')),
  }),
  ChannelList: list('Channel', 'The answer of **listChannels** ([VSA-APP-CHAN-2]).'),
  Invitation: obj('An invitation ([VSA-APP-INV-1]).', {
    invitationId: ref('OpaqueId'),
    state: en(INVITATION_STATES),
    reusable: bool,
    invitation: anyObject('The Out-of-Band invitation of [VSA-PUB-INV-1].'),
    shortUrl: ref('HttpsUrl'),
    flowId: nullable(ref('OpaqueId')),
    acceptances: arr(obj(undefined, { channelId, reused: bool, acceptedAt: ref('DateTime') })),
    createdAt: ref('DateTime'),
  }),
  InvitationList: list('Invitation', 'The answer of **listInvitations** ([VSA-APP-INV-3]).'),
  CreateInvitationRequest: input('The body of **createInvitation** ([VSA-APP-INV-2]).', [], { reusable: bool, ...goal }),
  ReferPeerRequest: input('The body of **referPeer** ([VSA-APP-INV-4]).', ['did'], {
    did: ref('Did'), label: { type: 'string' }, imageUrl: ref('HttpsUrl'), ...goal,
  }),
  MessageSent: obj('The answer of a call that sends a message ([VSA-APP-MOD-3]).', { messageId: ref('OpaqueId') }),
  PeerForm: {
    description: 'The peer of a flow that the application starts ([VSA-APP-FLOW-1]).',
    oneOf: [
      ref('Did'),
      input('The peer of a channel.', ['channelId'], { channelId }),
      input('The peer that accepts an invitation that the agent creates for the flow.', ['invitation'], { invitation: input(undefined, [], goal) }),
      input('A wallet of OpenID4VC.', ['wallet'], { wallet: input(undefined, [], {}) }),
    ],
  },
  RequestCredentialRequest: input('The body of **requestCredential** served here ([VSA-APP-FLOW-1], [VSA-ADM-FLOW-7]).', ['vsId', 'issuer', 'schemaId'], {
    vsId: ref('RegistryId'),
    issuer: { oneOf: [ref('Did'), input('The peer of a channel.', ['channelId'], { channelId })] },
    schemaId, claims,
    documentIds: arr(ref('OpaqueId')), credentialIds: arr(ref('OpaqueId')), replaces: ref('ExchangeId'), reference: ref('OpaqueId'),
  }),
  OfferCredentialRequest: input('The body of **offerCredential** served here ([VSA-APP-FLOW-1], [VSA-APP-FLOW-4], [VSA-ADM-FLOW-8]).', ['vsId', 'peer', 'schemaId'], {
    vsId: ref('RegistryId'), peer: ref('PeerForm'), schemaId, reference: ref('OpaqueId'), offer: ref('Offer'),
  }),
  RequestPresentationRequest: input('The body of **requestPresentation** served here ([VSA-APP-FLOW-1], [VSA-ADM-FLOW-9]).', ['vsId', 'peer', 'requests'], {
    vsId: ref('RegistryId'),
    peer: ref('PeerForm'),
    requests: arr(input(undefined, ['schemaId', 'anchored'], {
      schemaId, anchored: bool, claims: arr({ type: 'string' }, { uniqueItems: true }), max: int(1),
    }), { minItems: 1 }),
    purpose: { type: 'string' },
    reference: ref('OpaqueId'),
  }),
  Protocols: arr(obj(undefined, { module: { type: 'string' }, protocols: arr({ type: 'string' }) }), { description: 'The answer of **listProtocols** ([VSA-APP-MOD-2]).' }),
  SendBasicMessageRequest: send('sendBasicMessage', ['content'], { content: { type: 'string' }, parentThreadId: thread }),
  SendReceiptsRequest: send('sendReceipts', ['receipts'], {
    receipts: arr(input(undefined, ['messageId', 'state', 'timestamp'], {
      messageId: { type: 'string' }, state: en(['created', 'submitted', 'received', 'viewed', 'deleted']), timestamp: ref('DateTime'),
    })),
  }),
  SendReactionsRequest: send('sendReactions', ['reactions'], {
    reactions: arr(input(undefined, ['messageId', 'emoji', 'action', 'timestamp'], {
      messageId: { type: 'string' }, emoji: { type: 'string' }, action: en(['react', 'unreact']), timestamp: ref('DateTime'),
    })),
  }),
  Profile: input('A profile ([VSA-APP-MOD-6]).', [], {
    displayName: { type: 'string' }, displayPicture: {}, displayIcon: {}, description: { type: 'string' }, preferredLanguage: { type: 'string' },
  }),
  SendProfileRequest: send('sendProfile', [], { profile: ref('Profile'), sendBackYours: bool, threadId: thread, parentThreadId: thread }),
  RequestProfileRequest: send('requestProfile', [], { query: arr({ type: 'string' }) }),
  MediaItem: {
    ...input('An item of **shareMedia** ([VSA-APP-MOD-5]).', [], {
      id: { type: 'string' }, uri: { type: 'string' }, json: {}, mimeType: { type: 'string' }, fileName: { type: 'string' },
      description: { type: 'string' }, byteCount: int(), ciphering: anyObject(), metadata: anyObject(),
    }),
    oneOf: [{ required: ['uri'] }, { required: ['json'], not: { required: ['ciphering'] } }],
  },
  ShareMediaRequest: send('shareMedia', ['items'], { items: arr(ref('MediaItem')), description: { type: 'string' }, parentThreadId: thread }),
  OfferCallRequest: send('offerCall', ['callType', 'parameters'], {
    callType: en(['audio', 'video', 'service']), parameters: anyObject(), description: { type: 'string' },
    offerStartTime: ref('DateTime'), offerExpirationTime: ref('DateTime'),
  }),
  AcceptCallRequest: send('acceptCall', ['threadId', 'parameters'], { threadId: thread, parameters: anyObject() }),
  CallThreadRequest: send('rejectCall** and of **endCall', ['threadId'], { threadId: thread }),
  SendMenuRequest: send('sendMenu', ['menu'], {
    menu: input(undefined, ['title', 'options'], {
      title: { type: 'string' }, description: { type: 'string' },
      options: arr(input(undefined, ['name', 'title'], {
        name: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' }, disabled: bool,
        form: input(undefined, [], { description: { type: 'string' }, submitLabel: { type: 'string' }, params: arr(anyObject()) }),
      })),
    }),
  }),
  SendQuestionRequest: send('sendQuestion', ['question', 'validResponses'], {
    question: { type: 'string' }, validResponses: arr(input(undefined, ['text'], { text: { type: 'string' } })), detail: { type: 'string' },
  }),
  RequestMrtdRequest: send('requestMrz** and of **requestEmrtdData', [], { parentThreadId: thread }),
  QueryFeaturesRequest: send('queryFeatures', ['queries'], {
    queries: arr(input(undefined, ['featureType', 'match'], { featureType: { type: 'string' }, match: { type: 'string' } })),
  }),
  BasicMessage: obj('A basic message ([VSA-APP-MOD-4]).', {
    messageId: ref('OpaqueId'), channelId, role: en(['SENDER', 'RECEIVER']), content: { type: 'string' },
    threadId: nullable(thread), parentThreadId: nullable(thread), sentAt: nullable(ref('DateTime')), createdAt: ref('DateTime'),
  }),
  BasicMessageList: list('BasicMessage', 'The answer of **listBasicMessages**.'),
  CredentialDefinition: obj('An AnonCreds credential definition of a tenant ([VSA-APP-AC-2]).', {
    credentialDefinitionId: { type: 'string' }, schemaId, revocable: bool, createdAt: ref('DateTime'),
  }),
  CredentialDefinitionList: list('CredentialDefinition', 'The answer of **listCredentialDefinitions**.'),
  CreateCredentialDefinitionRequest: input('The body of **createCredentialDefinition** ([VSA-APP-AC-3]).', ['schemaId'], { schemaId }),
  ApplicationEvent: {
    type: 'object', description: 'An event that the agent records for the application ([VSA-APP-EVT-1]). It has the members of an event of [VSA-ADM-REC-2], and `data`.',
    required: ['position', 'at', 'vsId', 'type', 'data'],
    properties: {
      position: ref('OpaqueId'), at: ref('DateTime'), vsId: ref('RegistryId'),
      type: str(`One of: ${APP_EVENT_TYPES.join(', ')}, or the type of an extension module ([VSA-APP-MOD-9]).`),
      data: anyObject('The members that [VSA-APP-EVT-1] names for the type.'),
    },
  },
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
  return d;
}

const FILES = {
  tenancy: ['tenancy.schema.json', 'VS Agent v5: objects of the tenant management interface',
    'The shape of every object of [VSA-TEN]. An object that a caller sends refuses an unknown field. An object that the agent returns can carry fields that a later minor version adds.', tenancy],
  admin: ['admin.schema.json', 'VS Agent v5: objects of the administration interface',
    'The shape of every object of [VSA-ADM] ([VSA-ADM-CONV-5]). An object that a client sends refuses an unknown field. An object that the agent returns can carry fields that a later minor version adds.', admin],
  application: ['application.schema.json', 'VS Agent v5: objects of the application interface',
    'The shape of every object that [VSA-APP] adds ([VSA-APP-CONV-6]). The objects of the methods of [VSA-APP-CONV-4] are in admin.schema.json. An object that a client sends refuses an unknown field. An object that the agent returns can carry fields that a later minor version adds.', application],
};
const SCHEMAS = {};
for (const [k, [file, title, description, defs]] of Object.entries(FILES)) {
  SCHEMAS[k] = write(file, `https://verana.io/schemas/v5/vs-agent/${file}`, title, description, defs);
}

// ---------------------------------------------------------------- operations and OpenAPI
// One row per call: name, method, path, rule, and options. `q`: query parameters. `body`: the definition of the body.
// `res`: the status and the definition of the answer. `pub`: no authentication.
const paging = ['limit', 'cursor'];
const flowFilters = ['vsId', 'type', 'role', 'status', 'attention', 'schemaId', 'peer', 'accreditationId', 'exchangeId', 'reference', 'includeFinal'];
const S1 = '/v5/services/{vsId}';
const setting = (name, seg, rule, def, extra = []) => [
  [`get${name}`, 'GET', `${S1}/settings/${seg}`, rule, { res: [200, def] }],
  [`set${name}`, 'PUT', `${S1}/settings/${seg}`, rule, { body: `${def}Input`, res: [200, def] }],
  ...extra,
];
const ADMIN_OPS = [
  ['getDescriptor', 'GET', '/v5/descriptor', 'VSA-ADM-DESC-1', { res: [200, 'Descriptor'], pub: true }],
  ['createChallenge', 'POST', '/v5/auth/challenge', 'VSA-ADM-AUTH-2', { body: 'ChallengeRequest', res: [200, 'Challenge'], pub: true }],
  ['createToken', 'POST', '/v5/auth/token', 'VSA-ADM-AUTH-3', { body: 'TokenRequest', res: [200, 'Token'], pub: true }],
  ['getSession', 'GET', '/v5/auth/session', 'VSA-ADM-AUTH-7', { res: [200, 'Session'] }],
  ['deleteSession', 'DELETE', '/v5/auth/session', 'VSA-ADM-AUTH-7', { res: [204] }],
  ['listFlows', 'GET', '/v5/flows', 'VSA-ADM-FLOW-4', { q: [...flowFilters, ...paging], res: [200, 'FlowList'] }],
  ['countFlows', 'GET', '/v5/flows/count', 'VSA-ADM-FLOW-5', { q: flowFilters, res: [200, 'FlowCount'] }],
  ['getFlow', 'GET', '/v5/flows/{flowId}', 'VSA-ADM-FLOW-6', { res: [200, 'Flow'] }],
  ['requestCredential', 'POST', '/v5/flows/issuances/requests', 'VSA-ADM-FLOW-7', { body: 'RequestCredentialRequest', res: [201, 'Flow'] }],
  ['offerCredential', 'POST', '/v5/flows/issuances/offers', 'VSA-ADM-FLOW-8', { body: 'OfferCredentialRequest', res: [201, 'Flow'] }],
  ['requestPresentation', 'POST', '/v5/flows/presentations/requests', 'VSA-ADM-FLOW-9', { body: 'RequestPresentationRequest', res: [201, 'Flow'] }],
  ['retryFlow', 'POST', '/v5/flows/{flowId}/retry', 'VSA-ADM-FLOW-10', { res: [200, 'Flow'] }],
  ['reportTransaction', 'POST', '/v5/flows/{flowId}/transactions', 'VSA-ADM-FLOW-11', { body: 'ReportTransactionRequest', res: [202, 'Flow'] }],
  ['abandonFlow', 'POST', '/v5/flows/{flowId}/abandon', 'VSA-ADM-FLOW-14', { res: [200, 'Flow'] }],
  ['completeInformationStep', 'POST', '/v5/flows/{flowId}/information-step', 'VSA-ADM-FLOW-17', { res: [200, 'Flow'] }],
  ['listTasks', 'GET', '/v5/tasks', 'VSA-ADM-TASK-4', { q: ['vsId', 'kind', ...paging], res: [200, 'TaskList'] }],
  ['countTasks', 'GET', '/v5/tasks/count', 'VSA-ADM-TASK-4', { q: ['vsId'], res: [200, 'TaskCount'] }],
  ['getTask', 'GET', '/v5/tasks/{taskId}', 'VSA-ADM-TASK-4', { res: [200, 'Task'] }],
  ['submitTask', 'POST', '/v5/tasks/{taskId}/actions', 'VSA-ADM-TASK-6', { body: 'TaskAction', res: [200, 'Flow'] }],
  ['uploadDocument', 'POST', '/v5/flows/{flowId}/documents', 'VSA-ADM-DOC-2', { multipart: true, res: [201, 'Document'] }],
  ['uploadServiceDocument', 'POST', `${S1}/documents`, 'VSA-ADM-DOC-2', { multipart: true, res: [201, 'Document'] }],
  ['listDocuments', 'GET', '/v5/flows/{flowId}/documents', 'VSA-ADM-DOC-3', { res: [200, 'DocumentList'] }],
  ['downloadDocument', 'GET', '/v5/documents/{documentId}', 'VSA-ADM-DOC-3', { binary: true, res: [200] }],
  ['deleteDocument', 'DELETE', '/v5/documents/{documentId}', 'VSA-ADM-DOC-3', { res: [204] }],
  ['getService', 'GET', S1, 'VSA-ADM-WAL-1', { res: [200, 'Service'] }],
  ['listCredentials', 'GET', `${S1}/credentials`, 'VSA-ADM-WAL-4', { q: ['schemaId', 'state', 'presentation', ...paging], res: [200, 'CredentialList'] }],
  ['getCredential', 'GET', '/v5/credentials/{credentialId}', 'VSA-ADM-WAL-4', { q: ['period'], res: [200, 'CredentialDetail'] }],
  ['listPresentationsMade', 'GET', `${S1}/presentations/made`, 'VSA-ADM-PRES-2', { q: ['credentialId', 'schemaId', 'peer', 'outcome', 'from', 'to', ...paging], res: [200, 'PresentationMadeList'] }],
  ['getPresentationMade', 'GET', '/v5/presentations/made/{presentationId}', 'VSA-ADM-PRES-2', { res: [200, 'PresentationMadeDetail'] }],
  ['listPresentationsReceived', 'GET', `${S1}/presentations/received`, 'VSA-ADM-PRES-4', { q: ['peer', 'schemaId', 'outcome', 'from', 'to', ...paging], res: [200, 'PresentationReceivedList'] }],
  ['getPresentationReceived', 'GET', '/v5/presentations/received/{presentationId}', 'VSA-ADM-PRES-4', { res: [200, 'PresentationReceivedDetail'] }],
  ['getPresentationEvidence', 'GET', '/v5/presentations/{presentationId}/evidence', 'VSA-ADM-PRES-5', { res: [200, 'PresentationEvidence'] }],
  ['listIssuedCredentials', 'GET', `${S1}/issued`, 'VSA-ADM-ISSUED-2', { q: ['holder', 'schemaId', 'state', 'revocationWaiting', 'from', 'to', ...paging], res: [200, 'IssuedCredentialList'] }],
  ['getIssuedCredential', 'GET', '/v5/issued/{credentialId}', 'VSA-ADM-ISSUED-2', { res: [200, 'IssuedCredentialDetail'] }],
  ['revokeIssuedCredential', 'POST', '/v5/issued/{credentialId}/revoke', 'VSA-ADM-ISSUED-3', { body: 'RevokeRequest', res: [200, 'IssuedCredential'] }],
  ...setting('SignInSettings', 'sign-in', 'VSA-ADM-SET-2', 'SignInSettings'),
  ...setting('ServiceCredentialClaims', 'service-credential', 'VSA-ADM-SET-3', 'ServiceCredentialClaims'),
  ...setting('Policy', 'policy', 'VSA-ADM-SET-4', 'Policy'),
  ...setting('OnboardingOffer', 'offers/{validatorAccreditationId}', 'VSA-ADM-SET-5', 'OnboardingOffer', [
    ['deleteOnboardingOffer', 'DELETE', `${S1}/settings/offers/{validatorAccreditationId}`, 'VSA-ADM-SET-5', { res: [204] }],
  ]),
  ['listServiceEntries', 'GET', `${S1}/settings/entries`, 'VSA-ADM-SET-6', { res: [200, 'ServiceEntryList'] }],
  ['addServiceEntry', 'POST', `${S1}/settings/entries`, 'VSA-ADM-SET-6', { body: 'ServiceEntryInput', res: [201, 'ServiceEntry'] }],
  ['removeServiceEntry', 'DELETE', `${S1}/settings/entries/{entryId}`, 'VSA-ADM-SET-6', { res: [204] }],
  ...setting('NotificationSettings', 'notifications', 'VSA-ADM-SET-7', 'NotificationSettings'),
  ['listApplicationKeys', 'GET', `${S1}/settings/application-keys`, 'VSA-ADM-SET-8', { res: [200, 'ApplicationKeyList'] }],
  ['createApplicationKey', 'POST', `${S1}/settings/application-keys`, 'VSA-ADM-SET-8', { body: 'ApplicationKeyInput', res: [201, 'ApplicationKeyCreated'] }],
  ['deleteApplicationKey', 'DELETE', `${S1}/settings/application-keys/{keyId}`, 'VSA-ADM-SET-8', { res: [204] }],
  ...setting('Openid4vcSettings', 'openid4vc', 'VSA-ADM-SET-9', 'Openid4vcSettings'),
  ...setting('ApplicationAccess', 'application-access', 'VSA-ADM-SET-13', 'ApplicationAccess'),
  ['getImport', 'GET', `${S1}/import`, 'VSA-ADM-SET-10', { res: [200, 'Import'] }],
  ['confirmImport', 'POST', `${S1}/import/confirm`, 'VSA-ADM-SET-10', { res: [200, 'Import'] }],
  ['discardImport', 'DELETE', `${S1}/import`, 'VSA-ADM-SET-10', { res: [204] }],
  ['listKeys', 'GET', `${S1}/settings/keys`, 'VSA-ADM-SET-11', { res: [200, 'KeyList'] }],
  ['endKey', 'POST', `${S1}/settings/keys/{keyId}/end`, 'VSA-ADM-SET-11', { res: [200, 'KeyList'] }],
  ['getVsAccount', 'GET', `${S1}/settings/vs-account`, 'VSA-ADM-SET-12', { res: [200, 'VsAccountSettings'] }],
  ['prepareNextVsAccount', 'POST', `${S1}/settings/vs-account/next`, 'VSA-ADM-SET-12', { res: [200, 'VsAccountSettings'] }],
  ['discardNextVsAccount', 'DELETE', `${S1}/settings/vs-account/next`, 'VSA-ADM-SET-12', { res: [200, 'VsAccountSettings'] }],
  ['listActs', 'GET', '/v5/acts', 'VSA-ADM-REC-1', { q: ['vsId', 'from', 'to', 'author', ...paging], res: [200, 'ActList'] }],
  ['listEvents', 'GET', '/v5/events', 'VSA-ADM-REC-4', { q: ['after', 'limit'], res: [200, 'Events'], stream: true }],
];
const T1 = '/v5/tenants/{tenantId}';
const TENANCY_OPS = [
  ['getInstallation', 'GET', '/v5/installation', 'VSA-TEN-INST-1', { res: [200, 'Installation'] }],
  ['prepareTenant', 'PUT', T1, 'VSA-TEN-OPS-2', { body: 'PrepareTenantRequest', res: [200, 'Tenant'] }],
  ['getTenant', 'GET', T1, 'VSA-TEN-OPS-4', { res: [200, 'Tenant'] }],
  ['listTenants', 'GET', '/v5/tenants', 'VSA-TEN-OPS-4', { q: ['condition', 'corporationId', 'host', ...paging], res: [200, 'TenantList'] }],
  ['activateTenant', 'POST', `${T1}/activate`, 'VSA-TEN-OPS-5', { body: 'ActivateTenantRequest', res: [200, 'Tenant'] }],
  ['exportTenant', 'POST', `${T1}/export`, 'VSA-TEN-OPS-6', { body: 'ExportTenantRequest', res: [200, 'Tenant'] }],
  ['closeTenant', 'POST', `${T1}/close`, 'VSA-TEN-OPS-7', { res: [200, 'Tenant'] }],
  ['discardTenant', 'DELETE', T1, 'VSA-TEN-OPS-8', { res: [204] }],
  ['getHost', 'GET', '/v5/hosts/{host}', 'VSA-TEN-OPS-11', { res: [200, 'HostAnswer'] }],
  ['prepareNextIdentifier', 'PUT', `${T1}/next-identifier`, 'VSA-TEN-OPS-12', { body: 'PrepareNextIdentifierRequest', res: [200, 'Tenant'] }],
  ['discardNextIdentifier', 'DELETE', `${T1}/next-identifier`, 'VSA-TEN-OPS-13', { res: [204] }],
  ['importTenant', 'POST', `${T1}/import`, 'VSA-TEN-OPS-14', { body: 'ImportTenantRequest', res: [200, 'Tenant'] }],
  ['discardFormerIdentifier', 'DELETE', `${T1}/former-identifiers/{host}`, 'VSA-TEN-OPS-15', { res: [204] }],
  ['listFacts', 'GET', '/v5/facts', 'VSA-TEN-FACTS-2', { q: ['after', 'limit'], res: [200, 'Facts'], stream: true }],
];
const sendOp = (name, seg, def) => [name, 'POST', `${T1}/didcomm/${seg}`, 'VSA-APP-MOD-3', { body: def, res: [202, 'MessageSent'] }];
const APPLICATION_OPS = [
  ['listChannels', 'GET', `${T1}/channels`, 'VSA-APP-CHAN-2', { q: ['state', 'kind', 'peer', 'invitationId', ...paging], res: [200, 'ChannelList'] }],
  ['getChannel', 'GET', `${T1}/channels/{channelId}`, 'VSA-APP-CHAN-2', { res: [200, 'Channel'] }],
  ['terminateChannel', 'POST', `${T1}/channels/{channelId}/terminate`, 'VSA-APP-CHAN-3', { res: [200, 'Channel'] }],
  ['deleteChannel', 'DELETE', `${T1}/channels/{channelId}`, 'VSA-APP-CHAN-4', { q: ['notify'], res: [204] }],
  ['createInvitation', 'POST', `${T1}/invitations`, 'VSA-APP-INV-2', { body: 'CreateInvitationRequest', res: [201, 'Invitation'] }],
  ['listInvitations', 'GET', `${T1}/invitations`, 'VSA-APP-INV-3', { q: ['state', 'reusable', 'channelId', ...paging], res: [200, 'InvitationList'] }],
  ['getInvitation', 'GET', `${T1}/invitations/{invitationId}`, 'VSA-APP-INV-3', { res: [200, 'Invitation'] }],
  ['deleteInvitation', 'DELETE', `${T1}/invitations/{invitationId}`, 'VSA-APP-INV-3', { res: [204] }],
  ['referPeer', 'POST', `${T1}/channels/{channelId}/referrals`, 'VSA-APP-INV-4', { body: 'ReferPeerRequest', res: [202, 'MessageSent'] }],
  ['listProtocols', 'GET', `${T1}/didcomm/protocols`, 'VSA-APP-MOD-2', { res: [200, 'Protocols'] }],
  sendOp('sendBasicMessage', 'basic-messages', 'SendBasicMessageRequest'),
  sendOp('sendReceipts', 'receipts', 'SendReceiptsRequest'),
  sendOp('sendReactions', 'reactions', 'SendReactionsRequest'),
  sendOp('sendProfile', 'user-profile/send', 'SendProfileRequest'),
  sendOp('requestProfile', 'user-profile/request', 'RequestProfileRequest'),
  sendOp('shareMedia', 'media-sharing', 'ShareMediaRequest'),
  sendOp('offerCall', 'calls', 'OfferCallRequest'),
  sendOp('acceptCall', 'calls/accept', 'AcceptCallRequest'),
  sendOp('rejectCall', 'calls/reject', 'CallThreadRequest'),
  sendOp('endCall', 'calls/end', 'CallThreadRequest'),
  sendOp('sendMenu', 'action-menu', 'SendMenuRequest'),
  sendOp('sendQuestion', 'question-answer', 'SendQuestionRequest'),
  sendOp('requestMrz', 'mrtd/request-mrz', 'RequestMrtdRequest'),
  sendOp('requestEmrtdData', 'mrtd/request-emrtd', 'RequestMrtdRequest'),
  sendOp('queryFeatures', 'discover-features', 'QueryFeaturesRequest'),
  ['listBasicMessages', 'GET', `${T1}/didcomm/basic-messages`, 'VSA-APP-MOD-4', { q: ['channelId', 'role', ...paging], res: [200, 'BasicMessageList'] }],
  ['listCredentialDefinitions', 'GET', `${T1}/anoncreds/credential-definitions`, 'VSA-APP-AC-2', { q: ['schemaId', ...paging], res: [200, 'CredentialDefinitionList'] }],
  ['createCredentialDefinition', 'POST', `${T1}/anoncreds/credential-definitions`, 'VSA-APP-AC-3', { body: 'CreateCredentialDefinitionRequest', res: [200, 'CredentialDefinition'] }],
];
const INTERFACES = [
  { tag: 'administration', file: 'admin.schema.json', defs: SCHEMAS.admin, ops: ADMIN_OPS, security: [{ session: [] }, { identityProvider: [] }],
    server: { url: '{base}', description: 'The address of a tenant ([VSA-ADM-CONV-2]).', variables: { base: { default: 'https://service.example' } } },
    description: 'The administration interface ([VSA-ADM]). The application interface serves the calls of [VSA-APP-CONV-4] with `/v5/tenants/{tenantId}` in the place of `/v5`.' },
  { tag: 'tenant-management', file: 'tenancy.schema.json', defs: SCHEMAS.tenancy, ops: TENANCY_OPS, security: [],
    server: { url: '{tenancy}', description: 'The listener `TENANCY_LISTEN`, internal ([VSA-TEN-CONV-1]).', variables: { tenancy: { default: 'http://agent.internal:8081' } } },
    description: 'The tenant management interface ([VSA-TEN]).' },
  { tag: 'application', file: 'application.schema.json', defs: SCHEMAS.application, ops: APPLICATION_OPS, security: [{ applicationKey: [] }],
    server: { url: '{application}', description: 'The listener `APP_LISTEN`, internal ([VSA-APP-CONV-1]).', variables: { application: { default: 'http://agent.internal:8082' } } },
    description: 'What the application interface adds ([VSA-APP]).' },
];
const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'VS Agent v5 interfaces', version: '5.0',
    description: 'Built from the JSON Schemas of the VS Agent v5 Specification, which are normative for shapes; the specification is normative for behaviour ([VSA-ADM-CONV-6]). Rule identifiers in square brackets refer to it. This document adds no rule.',
  },
  tags: INTERFACES.map(({ tag, description }) => ({ name: tag, description })),
  components: {
    securitySchemes: {
      session: { type: 'http', scheme: 'bearer', description: 'The token of **createToken** ([VSA-ADM-AUTH-3]).' },
      identityProvider: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'An access token of the identity provider of the tenant ([VSA-ADM-OIDC-1]).' },
      applicationKey: { type: 'http', scheme: 'bearer', description: 'An application key of the tenant ([VSA-APP-CONV-2]).' },
    },
  },
  paths: {},
};
const queryParam = (name) => ({ name, in: 'query', required: false, schema: name === 'limit' ? { type: 'integer', minimum: 1 } : /^(attention|includeFinal|notify|reusable|revocationWaiting)$/.test(name) ? { type: 'boolean' } : { type: 'string' } });
for (const { tag, file, defs, ops, security, server } of INTERFACES) {
  const D = (n) => {
    if (!(n in defs)) throw new Error(`openapi: ${file} has no definition ${n}`);
    return { $ref: `schemas/${file}#/$defs/${n}` };
  };
  const seen = new Set();
  for (const [operationId, method, p, rule, o] of ops) {
    if (seen.has(operationId)) throw new Error(`openapi: ${operationId} is listed twice`);
    seen.add(operationId);
    const [status, def] = o.res;
    const parameters = [
      ...[...p.matchAll(/\{([A-Za-z]+)\}/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } })),
      ...(o.q ?? []).map(queryParam),
    ];
    const content = o.binary ? { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } }
      : def ? { 'application/json': { schema: D(def) }, ...(o.stream ? { 'text/event-stream': { schema: { type: 'string' } } } : {}) } : undefined;
    const item = (openapi.paths[p] ??= { servers: [server] });
    if (item[method.toLowerCase()]) throw new Error(`openapi: ${method} ${p} is listed twice`);
    item[method.toLowerCase()] = {
      operationId, tags: [tag], description: `[${rule}]`,
      security: o.pub ? [] : security,
      ...(parameters.length ? { parameters } : {}),
      ...(o.body ? { requestBody: { required: true, content: { 'application/json': { schema: D(o.body) } } } } : {}),
      ...(o.multipart ? { requestBody: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } } } } } : {}),
      responses: {
        [status]: { description: status === 204 ? 'Done.' : 'The answer.', ...(content ? { content } : {}) },
        default: { description: 'An error.', content: { 'application/problem+json': { schema: D('Problem') } } },
      },
    };
  }
}
fs.writeFileSync(path.join(out, 'openapi.json'), JSON.stringify(openapi, null, 2) + '\n');
console.log(`openapi.json: ${INTERFACES.reduce((n, i) => n + i.ops.length, 0)} operations`);

// ---------------------------------------------------------------- examples
const account = 'verana1qypqxpq9qcrsszg2pvxq6rs0zqg3yyc5lzv7xu';
const nextAccount = 'verana1zg69v7ys40x77y352eufp27daufrg4ncnjqz4w';
const did = 'did:webvh:QmT7exampleScid:acme.agents.example';
const nextDid = 'did:webvh:QmU8exampleScid:agent.acme.example';
const schema17 = 'vpr:verana:vna-testnet:cs:17';
const author = { kind: 'ACCOUNT', id: account };
const block = { reason: 'EGF_ACCEPTANCE', detail: 'Corporation 42 has not accepted version 3 of the governance framework of did:webvh:QmEexampleScid:ecosystem.example.',
  retries: true, nextRetryAt: '2026-12-16T10:20:00Z', data: { ecosystemDid: 'did:webvh:QmEexampleScid:ecosystem.example', version: 3 } };
const task = { taskId: 't_01J8', flowId: 'f_01J8', vsId: '812', kind: 'ISSUANCE_REVIEW', openedAt: '2026-12-16T10:00:00Z', deadline: null,
  actions: ['request-information', 'offer', 'refuse'], canAct: true, reason: null, version: '1' };
const flowSummary = { flowId: 'f_01J8', vsId: '812', type: 'ISSUANCE', role: 'ISSUER', peer: { did: 'did:webvh:QmSexampleScid:supplier.example' },
  schemaId: schema17, schemaIds: [], accreditationId: null, validatorAccreditationId: null, exchangeIds: [], replaces: null, parentFlowId: null,
  reference: 'PO-2026-118', status: 'WAITING_INPUT',
  steps: [{ key: 'iss.received', state: 'DONE', startedAt: '2026-12-16T10:00:00Z', endedAt: '2026-12-16T10:00:00Z' },
    { key: 'iss.review', state: 'CURRENT', startedAt: '2026-12-16T10:00:00Z', endedAt: null },
    { key: 'iss.offered', state: 'UPCOMING', startedAt: null, endedAt: null }],
  step: 'iss.review', channel: 'ESTABLISHED', channelId: 'c_01J8', link: null, tasks: [task], block: null,
  startedAt: '2026-12-16T10:00:00Z', lastEventAt: '2026-12-16T10:00:00Z', expiresAt: null, version: '3' };
const tenant = { tenantId: 'acme', corporationId: '42', host: 'agent.acme.example', name: null, condition: 'active', did: nextDid,
  vsAccount: account, nextVsAccount: null, vsId: '812', providerEntry: 'did:webvh:QmPexampleScid:provider.example#hosting', failure: null,
  exportedAt: null, importedAt: null, address: 'https://agent.acme.example', nextIdentifier: null,
  formerIdentifiers: [{ did, host: 'acme.agents.example', name: 'acme', transitionUntil: '2027-01-15T10:00:00Z' }], schemaHosts: [] };
const EXAMPLES = [
  ['installation', 'tenancy', 'Installation', { contractVersion: '5.0', chainId: 'vna-testnet-1', vprId: 'vna-testnet', tenants: 2, limit: 100,
    accepting: true, healthy: true, openPaths: ['/.well-known/did.json', '/.well-known/did.jsonl', '/vt/', '/resources/', '/status/'],
    position: '418', eventStream: true, containers: ['W3C', 'ANONCREDS'] }],
  ['prepare-request', 'tenancy', 'PrepareTenantRequest', { corporationId: '42', ownAccount: false, name: 'acme' }],
  ['tenant-prepared', 'tenancy', 'Tenant', { ...tenant, host: 'acme.agents.example', name: 'acme', condition: 'prepared', did, vsId: null, providerEntry: null,
    address: null, formerIdentifiers: [] }],
  ['tenant-next-identifier', 'tenancy', 'Tenant', { ...tenant, host: 'acme.agents.example', name: 'acme', did, address: 'https://acme.agents.example',
    nextIdentifier: { did: nextDid, host: 'agent.acme.example', name: null }, formerIdentifiers: [] }],
  ['tenant-rotated', 'tenancy', 'Tenant', tenant],
  ['facts', 'tenancy', 'Facts', { items: [
    { position: '417', occurredAt: '2026-12-16T10:00:00Z', type: 'tenant.next-identifier', tenantId: 'acme', data: { did: nextDid, host: 'agent.acme.example' } },
    { position: '418', occurredAt: '2026-12-16T10:05:10Z', type: 'tenant.rotated', tenantId: 'acme', data: { did: nextDid, former: did, transitionUntil: '2027-01-15T10:00:00Z', held: true } },
  ], position: '418', reset: false }],
  ['problem-conflict', 'tenancy', 'Problem', { type: 'urn:verana:vsa:error:conflict', status: 409, title: 'Conflict',
    detail: 'The transition window of the identifier is open.', condition: 'active' }],
  ['descriptor', 'admin', 'Descriptor', { apiVersion: '5.0', chainId: 'vna-testnet-1', vprId: 'vna-testnet', audience: 'https://agent.acme.example',
    services: [{ vsId: '812', vid: nextDid, formerVids: [did], corporationId: '42',
      signIn: { wallet: true, identityProvider: { issuer: 'https://login.acme.example', audience: 'acme-wallet' } } }],
    flowTypes: FLOW_TYPES, startable: STARTABLE, taskKinds: TASK_KINDS,
    documents: { maxSize: 10485760, mediaTypes: ['application/pdf', 'image/png', 'image/jpeg'] }, limits: { requestsPerMinute: 600 },
    eventStream: true, containers: ['W3C', 'ANONCREDS'] }],
  ['challenge-request', 'admin', 'ChallengeRequest', { account, corporationId: '42' }],
  ['challenge', 'admin', 'Challenge', { nonce: 'k7JdVt3r9m4pX0aQe7ZkL2nB8sYdH5uCwJ1fTgR6iOq', expiresAt: '2026-12-16T10:10:00Z', audience: 'https://agent.acme.example' }],
  ['token', 'admin', 'Token', { token: 't9HsVt3r9m4pX0aQe7ZkL2nB8sYdH5uCwJ1fTgR6iOq', expiresAt: '2026-12-16T11:00:00Z',
    access: { account, corporationId: '42', member: true, delegate: false, msgTypes: [], delegation: null, vsIds: ['812'], configure: true, scope: 'FULL' } }],
  ['session-delegate', 'admin', 'Session', { expiresAt: '2026-12-16T11:00:00Z',
    access: { account, corporationId: '42', member: false, delegate: true, msgTypes: ['StartOnboarding'],
      delegation: { expiresAt: '2027-06-30T00:00:00Z', acceptanceStatus: 'CURRENT' }, vsIds: ['812'], configure: false, scope: 'FULL' } }],
  ['problem-sign-in-off', 'admin', 'Problem', { type: 'urn:verana:vsa:error:sign-in-off', status: 403, title: 'Sign-in switched off',
    detail: 'The wallet login of this service is switched off.' }],
  ['offer-request', 'admin', 'OfferCredentialRequest', { vsId: '812', peer: 'did:webvh:QmSexampleScid:supplier.example', schemaId: schema17, reference: 'PO-2026-118' }],
  ['flow', 'admin', 'Flow', { ...flowSummary, tasks: [{ ...task, data: { holder: { did: 'did:webvh:QmSexampleScid:supplier.example' }, schemaId: schema17 } }],
    timeline: [{ at: '2026-12-16T10:00:00Z', kind: 'MESSAGE', direction: 'OUT', name: 'issuance-request', summary: null, txHash: null, outcome: 'SUCCESS', actor: author }],
    data: { claims: null, documents: [], presentations: [], offer: null, outcome: [], summaryDocumentId: null } }],
  ['flow-blocked', 'admin', 'FlowSummary', { ...flowSummary, status: 'BLOCKED', step: 'iss.recording', tasks: [], block }],
  ['task-action-offer', 'admin', 'TaskAction', { action: 'offer', version: '1', data: { claims: { supplierCode: 'S-4471', tier: 'gold' }, validUntil: '2027-12-31T00:00:00Z' } }],
  ['service', 'admin', 'Service', { vsId: '812', vid: nextDid, nextVid: null, corporationId: '42', condition: 'active',
    serviceCredential: { exchangeId: 'x_01J8', issuer: nextDid, issuedAt: '2026-12-16T10:06:00Z', validUntil: null },
    identityCredential: { credentialId: 'cr_01J7', schemaId: 'vpr:verana:vna-testnet:cs:2', validUntil: '2027-06-30T00:00:00Z', replacementHeld: false },
    published: [{ id: `${nextDid}#vpr-schemas-service-vtc-vp`, type: 'LinkedVerifiablePresentation', serviceEndpoint: ['https://agent.acme.example/vt/service-vtc-vp.json'] }],
    resolver: { reason: 'VS_ACCOUNT', detail: 'The VS account is not authorized for TriggerResolver.', retries: true, nextRetryAt: '2026-12-16T10:16:00Z', data: {} },
    counts: { credentials: 3, openTasks: 1, blockedFlows: 0 } }],
  ['policy-input', 'admin', 'PolicyInput', { acceptOffersFrom: [{ issuer: 'did:webvh:QmEexampleScid:ecosystem.example', schemaIds: [schema17] }], requestValidity: '86400s' }],
  ['policy', 'admin', 'Policy', { acceptOffersFrom: [{ issuer: 'did:webvh:QmEexampleScid:ecosystem.example', schemaIds: [schema17] }], autoIssue: [],
    presentationRetention: '2592000s', offerValidity: '604800s', requestValidity: '86400s', updatedAt: '2026-12-16T10:30:00Z', updatedBy: author }],
  ['onboarding-offer-input', 'admin', 'OnboardingOfferInput', { schemaId: schema17, branding: { name: 'Acme Suppliers' },
    roles: [{ role: 'ISSUER', fees: { validation: '20', issuance: '0.5', verification: '0' }, validityPeriod: '31536000s',
      prerequisites: [{ label: 'Supplier agreement', url: 'https://acme.example/agreement' }],
      requested: [{ label: 'Company registration', description: 'A copy of the registration certificate.', required: true }],
      steps: [{ label: 'Send the request', onValidatorSite: false }], instructions: 'Send the request from your service.' }] }],
  ['import-pending', 'admin', 'Import', { status: 'PENDING', did, exportedAt: '2026-12-16T10:08:00Z', readAt: '2026-12-16T10:12:00Z', appliedAt: null,
    content: { credentialsHeld: 3, credentialsIssued: 118, toIssueAgain: 112, settings: ['service-credential', 'policy', 'notifications'] } }],
  ['keys', 'admin', 'KeyList', { items: [
    { keyId: 'k_01', verificationMethod: `${nextDid}#key-1`, type: 'Ed25519', relationships: ['assertionMethod', 'authentication'],
      createdAt: '2026-12-01T09:00:00Z', revoked: '2026-12-16T10:40:00Z', replacedBy: 'k_04' },
    { keyId: 'k_04', verificationMethod: `${nextDid}#key-4`, type: 'Ed25519', relationships: ['assertionMethod', 'authentication'],
      createdAt: '2026-12-16T10:40:00Z', revoked: null, replacedBy: null },
  ], nextCursor: null }],
  ['vs-account', 'admin', 'VsAccountSettings', { vsAccount: account, held: [account, nextAccount], nextVsAccount: nextAccount }],
  ['presentation-made', 'admin', 'PresentationMade', { presentationId: 'p_01J8', vsId: '812', at: '2026-12-16T10:50:00Z',
    verifier: { did: 'did:webvh:QmVexampleScid:buyer.example', identity: { trusted: true, name: 'Buyer' } }, flowId: 'f_01J9',
    items: [{ schemaId: schema17, outcome: 'PRESENTED', credentialIds: ['cr_01J8'], recorded: true },
      { schemaId: 'vpr:verana:vna-testnet:cs:21', outcome: 'NOTHING_TO_PRESENT', credentialIds: [], recorded: false }] }],
  ['issued-credential', 'admin', 'IssuedCredential', { credentialId: 'ic_01J8', vsId: '812', holder: { did: 'did:webvh:QmSexampleScid:supplier.example' },
    schemaId: schema17, exchangeId: 'x_01J9', container: 'W3C', validFrom: '2026-12-16T10:20:00Z', validUntil: '2027-12-31T00:00:00Z', state: 'VALID',
    revokedAt: null, replaces: null, replacedBy: null, flowId: 'f_01J8',
    revocation: { requestedAt: '2026-12-16T11:00:00Z', block: { reason: 'FEES', detail: 'The fee allowance is used up.', retries: true, nextRetryAt: '2026-12-16T11:10:00Z', data: {} } } }],
  ['events', 'admin', 'Events', { items: [
    { position: '9001', at: '2026-12-16T10:05:12Z', vsId: '812', type: 'service.identifier', target: { kind: 'SERVICE', id: '812' }, version: null },
    { position: '9002', at: '2026-12-16T10:06:01Z', vsId: '812', type: 'credential.published', target: { kind: 'CREDENTIAL', id: 'cr_01J7' }, version: '2' },
  ], position: '9002', reset: false }],
  ['channel', 'application', 'Channel', { channelId: 'c_01J8', peer: { did: 'did:webvh:QmSexampleScid:supplier.example' }, state: 'ESTABLISHED',
    verification: { result: 'VERIFIED', at: '2026-12-16T09:59:58Z' }, invitationId: null, createdAt: '2026-12-16T09:59:50Z', lastMessageAt: '2026-12-16T10:00:00Z' }],
  ['offer-request-wallet', 'application', 'OfferCredentialRequest', { vsId: '812', peer: { wallet: {} }, schemaId: 'vpr:verana:vna-testnet:cs:30',
    offer: { claims: { givenName: 'Ada', familyName: 'Lopez' }, validUntil: '2027-12-31T00:00:00Z' } }],
  ['presentation-request-invitation', 'application', 'RequestPresentationRequest', { vsId: '812', peer: { invitation: { goalCode: 'verify' } },
    requests: [{ schemaId: 'vpr:verana:vna-testnet:cs:30', anchored: false, claims: ['givenName'] }] }],
  ['send-basic-message', 'application', 'SendBasicMessageRequest', { channelId: 'c_01J8', content: 'Your credential is ready.' }],
  ['application-event', 'application', 'ApplicationEvent', { position: '9003', at: '2026-12-16T10:07:00Z', vsId: '812',
    type: 'didcomm.basic-messages.message-received',
    data: { messageId: 'm_01J8', channelId: 'c_01J8', role: 'RECEIVER', content: 'Thank you.', threadId: null, parentThreadId: null,
      sentAt: '2026-12-16T10:06:59Z', createdAt: '2026-12-16T10:07:00Z' } }],
];
const exampleDir = path.join(out, 'examples');
fs.rmSync(exampleDir, { recursive: true, force: true });
fs.mkdirSync(exampleDir, { recursive: true });
const index = [];
for (const [name, k, definition, value] of EXAMPLES) {
  const [file, , , defs] = FILES[k];
  if (!(definition in defs)) throw new Error(`examples: ${file} has no definition ${definition}`);
  fs.writeFileSync(path.join(exampleDir, `${name}.json`), JSON.stringify(value, null, 2) + '\n');
  index.push({ file: `${name}.json`, schema: `schemas/${file}`, definition });
}
fs.writeFileSync(path.join(exampleDir, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(`examples: ${EXAMPLES.length} files`);
