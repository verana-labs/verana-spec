// Source of the machine-readable files of the Verifiable Service Hosting Provider v5 Specification
// ([VSP-SCH]): schemas/api.schema.json, openapi.json, examples/*.json, test-vectors.json.
// These files are generated: change this script, not the files, then run
//   node tools/generate.mjs .
// from v5/hosting-provider. It needs Node.js 20 or later and no package.
// It checks its own bech32 code and every signature it produces. The examples are valid against the
// schemas; check them again with any JSON Schema 2020-12 validator after a change (examples/index.json
// names the definition of each example).
// The secp256k1 signatures of the test vectors change at each run: ECDSA signatures are not unique.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const out = process.argv[2];
const SCHEMA_ID = 'https://verana.io/schemas/v5/hosting-provider/api.schema.json';
const ref = (n) => ({ $ref: `#/$defs/${n}` });
const nullable = (s) => ({ anyOf: [s, { type: 'null' }] });
const str = (description, extra = {}) => ({ type: 'string', description, ...extra });

// ---------------------------------------------------------------- schemas
const CAUSES = ['CUSTOMER_REQUEST', 'ENTRY_MISMATCH', 'PAYMENT_REQUIRED', 'TERMS', 'OTHER', 'SERVICES_OPEN'];
const SERVICE_STATES = ['PREPARING', 'PREPARED', 'ACTIVE', 'SUSPENDED', 'CLOSED', 'FAILED'];
const CUSTOMER_STATES = ['NEW', 'ACTIVE', 'SUSPENDED', 'CLOSED'];
const ARCHIVE_STATES = ['PREPARING', 'READY', 'FAILED'];
const IMPORT_STATES = ['READING', 'READ', 'FAILED'];
const VS_MSG_TYPES = ['RecordCredentialIssuance', 'RecordCredentialPresentation', 'ValidateOnboarding', 'StoreDigest', 'RevokeDigest', 'TriggerResolver'];
const ERROR_CODES = ['invalid-request', 'unauthenticated', 'signature-invalid', 'payment-required', 'not-admitted', 'not-allowed', 'not-open', 'not-found', 'state-conflict', 'causes-hold', 'reference-conflict', 'too-large', 'invalid-content', 'rate-limited', 'internal', 'unavailable'];
const EVENT_TYPES = ['customer.state', 'customer.terms', 'service.state', 'service.expiry', 'service.item', 'service.identifier', 'service.archive', 'service.import', 'service.removed'];

const defs = {
  DateTime: str('A datetime in UTC ([VSP-API-6]).', { pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]+)?Z$' }),
  Duration: str('A duration: a decimal number of seconds followed by `s` ([VSP-API-6]).', { pattern: '^[0-9]+(\\.[0-9]{1,9})?s$' }),
  RegistryId: str('An id of the registry, in decimal digits ([VSP-API-5]).', { pattern: '^(0|[1-9][0-9]{0,19})$' }),
  Account: str('An account of the registry, as its address ([VSP-API-5]).', { pattern: '^[a-z0-9]{1,32}1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{38,}$', maxLength: 128 }),
  Did: str('A decentralized identifier ([VSP-API-5]).', { pattern: '^did:[a-z0-9]+:.+$', maxLength: 2048 }),
  OpaqueId: str('An opaque id, reference, cursor or position ([VSP-API-5]).', { pattern: '^[A-Za-z0-9._-]{1,128}$' }),
  HttpsUrl: str('An https address.', { pattern: '^https://[^\\s]+$', maxLength: 4096 }),
  DigestSri: str('A digest in the Subresource Integrity form.', { pattern: '^sha(256|384|512)-[A-Za-z0-9+/]+={0,2}$', maxLength: 256 }),
  Base64: str('A value in base64.', { pattern: '^[A-Za-z0-9+/]+={0,2}$' }),
  CompactJws: str('A JSON Web Signature in the compact form ([VSP-DISC-4]).', { pattern: '^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+$' }),
  MsgType: str('A message type of the VPR, by its name.', { pattern: '^[A-Z][A-Za-z]{1,63}$' }),
  ArchiveFormat: str('The name of a format of archive ([VSP-SVC-17]).', { pattern: '^[a-z0-9][a-z0-9.-]{0,63}$' }),
  Amount: {
    type: 'object', description: 'An amount of the registry ([VSP-API-5]).',
    required: ['denom', 'amount'],
    properties: { denom: str('The denomination.', { minLength: 1, maxLength: 128 }), amount: str('The amount, in decimal digits.', { pattern: '^(0|[1-9][0-9]*)$' }) },
  },
  Reason: {
    type: 'object', description: 'A cause that holds ([VSP-SVC-14], [VSP-CUST-6]).',
    required: ['code', 'detail'],
    properties: {
      code: { type: 'string', enum: CAUSES },
      detail: str('The cause, in words, for the person ([VSP-API-7]).'),
      services: { type: 'array', description: 'For `SERVICES_OPEN`: the ids of the services concerned.', items: ref('OpaqueId') },
    },
  },
  Problem: {
    type: 'object', description: 'An error, as a problem details object ([VSP-ERR-1]).',
    required: ['type', 'status', 'title', 'detail'],
    properties: {
      type: { type: 'string', enum: ERROR_CODES.map((c) => `urn:verana:vsp:error:${c}`) },
      status: { type: 'integer', minimum: 400, maximum: 599 },
      title: { type: 'string' },
      detail: { type: 'string' },
      violations: {
        type: 'array', description: 'For `invalid-content`.',
        items: { type: 'object', required: ['path', 'message'], properties: { path: str('A JSON Pointer to the field in the request body.'), message: { type: 'string' } } },
      },
      state: str('For `state-conflict`: the state the service or the account is in.'),
      reasons: { type: 'array', description: 'For `causes-hold` and `payment-required`.', items: ref('Reason') },
    },
  },
  Endpoint: {
    type: 'object', description: 'The `serviceEndpoint` of an entry of type `VerifiableServiceHostingProvider` in the DID Document of a provider ([VSP-DISC-1]).',
    required: ['uri', 'keys'],
    properties: {
      uri: ref('HttpsUrl'),
      keys: {
        type: 'array', minItems: 1, description: 'The public keys of the entry, each a JSON Web Key ([VSP-DISC-4]).',
        items: { type: 'object', required: ['kty'], properties: { kty: str('The key type.') } },
      },
    },
  },
  Descriptor: {
    type: 'object', description: 'The payload of the signed descriptor ([VSP-DISC-3]).',
    required: ['issuedAt', 'apiVersion', 'website', 'acceptsNewCustomers', 'acceptsNewServices', 'billing', 'eventStream', 'mcp', 'nextIdentifier', 'archiveFormats', 'limits'],
    properties: {
      issuedAt: ref('DateTime'),
      apiVersion: str('`major.minor`.', { pattern: '^[0-9]+\\.[0-9]+$' }),
      website: nullable(ref('HttpsUrl')),
      acceptsNewCustomers: { type: 'boolean' },
      acceptsNewServices: { type: 'boolean' },
      billing: { type: 'object', required: ['required'], properties: { required: { type: 'boolean' } } },
      eventStream: { type: 'boolean' },
      mcp: nullable(ref('HttpsUrl')),
      nextIdentifier: { type: 'boolean' },
      archiveFormats: { type: 'array', items: ref('ArchiveFormat'), uniqueItems: true },
      limits: {
        type: 'object',
        required: ['requestsPerMinute', 'preparationTime', 'registrationTime', 'closingNotice', 'dataRetrieval', 'acceptanceAge'],
        properties: {
          requestsPerMinute: { type: 'integer', minimum: 1 },
          preparationTime: ref('Duration'),
          registrationTime: ref('Duration'),
          closingNotice: ref('Duration'),
          dataRetrieval: nullable(ref('Duration')),
          acceptanceAge: ref('Duration'),
        },
      },
    },
  },
  Statement: {
    type: 'object', description: 'The payload of the signed registration statement ([VSP-SVC-4]).',
    required: ['serviceId', 'did', 'vsAccount', 'corporationId', 'issuedAt', 'expiresAt'],
    properties: {
      serviceId: ref('OpaqueId'), did: ref('Did'), vsAccount: ref('Account'), corporationId: ref('RegistryId'),
      issuedAt: ref('DateTime'), expiresAt: ref('DateTime'),
    },
  },
  ChallengeRequest: {
    type: 'object', additionalProperties: false, required: ['account', 'corporationId'],
    properties: { account: ref('Account'), corporationId: ref('RegistryId') },
  },
  Challenge: {
    type: 'object', required: ['nonce', 'audience', 'expiresAt'],
    properties: { nonce: ref('OpaqueId'), audience: ref('HttpsUrl'), expiresAt: ref('DateTime') },
  },
  TokenRequest: {
    type: 'object', additionalProperties: false, required: ['account', 'nonce', 'pubKey', 'signature'],
    properties: { account: ref('Account'), nonce: ref('OpaqueId'), pubKey: ref('Base64'), signature: ref('Base64') },
  },
  Access: {
    type: 'object', description: 'What the account of a session is for its Corporation ([VSP-AUTH-8]).',
    required: ['account', 'corporationId', 'member', 'delegate', 'msgTypes'],
    properties: {
      account: ref('Account'), corporationId: ref('RegistryId'),
      member: { type: 'boolean' }, delegate: { type: 'boolean' },
      msgTypes: { type: 'array', items: ref('MsgType') },
    },
  },
  Token: {
    type: 'object', required: ['token', 'expiresAt', 'access'],
    properties: { token: ref('OpaqueId'), expiresAt: ref('DateTime'), access: ref('Access') },
  },
  Session: {
    type: 'object', required: ['expiresAt', 'access'],
    properties: { expiresAt: ref('DateTime'), access: ref('Access') },
  },
  Terms: {
    type: 'object', description: 'The acceptance in force ([VSP-CUST-2]).',
    required: ['digestSri', 'current', 'acceptedAt', 'statement', 'account', 'pubKey', 'signature'],
    properties: {
      digestSri: ref('DigestSri'), current: { type: 'boolean' }, acceptedAt: ref('DateTime'),
      statement: str('The string that was signed.'), account: ref('Account'), pubKey: ref('Base64'), signature: ref('Base64'),
    },
  },
  Customer: {
    type: 'object', description: 'The customer account ([VSP-CUST-1]).',
    required: ['corporationId', 'state', 'reasons', 'terms', 'billing'],
    properties: {
      corporationId: ref('RegistryId'),
      state: { type: 'string', enum: CUSTOMER_STATES },
      reasons: { type: 'array', items: ref('Reason') },
      terms: nullable(ref('Terms')),
      billing: {
        type: 'object', required: ['status', 'url'],
        properties: { status: { type: 'string', enum: ['NOT_REQUIRED', 'NOT_SET', 'OK', 'ACTION_REQUIRED'] }, url: nullable(ref('HttpsUrl')) },
      },
    },
  },
  TermsAcceptance: {
    type: 'object', additionalProperties: false, required: ['digestSri', 'acceptedAt', 'pubKey', 'signature'],
    properties: { digestSri: ref('DigestSri'), acceptedAt: ref('DateTime'), pubKey: ref('Base64'), signature: ref('Base64') },
  },
  Price: {
    type: 'object', description: 'What the provider asks for an item ([VSP-CAT-1]).',
    required: ['amount', 'currency', 'period', 'text'],
    properties: {
      amount: nullable(str('An amount in decimal digits, with a point.', { pattern: '^[0-9]+(\\.[0-9]+)?$' })),
      currency: nullable(str('An ISO 4217 code.', { pattern: '^[A-Z]{3}$' })),
      period: nullable({ type: 'string', enum: ['ONCE', 'MONTH', 'YEAR'] }),
      text: nullable({ type: 'string' }),
    },
  },
  Recommended: {
    type: 'object', description: 'The settings recommended for the VS account ([VSP-CAT-1]).',
    required: ['msgTypes', 'spendLimit', 'period', 'feeSpendLimit'],
    properties: {
      msgTypes: { type: 'array', items: { type: 'string', enum: VS_MSG_TYPES }, uniqueItems: true },
      spendLimit: { type: 'array', items: ref('Amount') },
      period: nullable(ref('Duration')),
      feeSpendLimit: { type: 'array', items: ref('Amount') },
    },
  },
  Item: {
    type: 'object', description: 'An item of the catalogue ([VSP-CAT-1]).',
    required: ['id', 'name', 'description', 'infoUrl', 'offered', 'price', 'recommended', 'prerequisites'],
    properties: {
      id: ref('OpaqueId'), name: { type: 'string' }, description: { type: 'string' }, infoUrl: nullable(ref('HttpsUrl')), offered: { type: 'boolean' },
      price: nullable(ref('Price')), recommended: ref('Recommended'),
      prerequisites: { type: 'array', items: { type: 'string' } },
    },
  },
  Catalogue: {
    type: 'object', description: 'The catalogue of an entry ([VSP-CAT-3]).',
    required: ['name', 'description', 'items', 'nextCursor'],
    properties: { name: { type: 'string' }, description: { type: 'string' }, items: { type: 'array', items: ref('Item') }, nextCursor: nullable(ref('OpaqueId')) },
  },
  Service: {
    type: 'object', description: 'A hosted service ([VSP-SVC-1]).',
    required: ['id', 'reference', 'item', 'corporationId', 'state', 'reasons', 'did', 'nextDid', 'vsAccount', 'vsId', 'recommended', 'statement', 'expiresAt', 'dataUrl', 'archive', 'import', 'createdAt'],
    properties: {
      id: ref('OpaqueId'), reference: ref('OpaqueId'), item: ref('OpaqueId'), corporationId: ref('RegistryId'),
      state: { type: 'string', enum: SERVICE_STATES },
      reasons: { type: 'array', items: ref('Reason') },
      did: nullable(ref('Did')), nextDid: nullable(ref('Did')), vsAccount: nullable(ref('Account')), vsId: nullable(ref('RegistryId')),
      recommended: nullable(ref('Recommended')), statement: nullable(ref('CompactJws')),
      expiresAt: nullable(ref('DateTime')), dataUrl: nullable(ref('HttpsUrl')),
      archive: nullable(ref('Archive')), import: nullable(ref('Import')), createdAt: ref('DateTime'),
    },
  },
  Archive: {
    type: 'object', description: 'The archive of the data of a service, for a service that leaves ([VSP-SVC-17]).',
    required: ['state', 'format', 'url', 'expiresAt', 'detail'],
    properties: {
      state: { type: 'string', enum: ARCHIVE_STATES }, format: ref('ArchiveFormat'),
      url: nullable(ref('HttpsUrl')), expiresAt: nullable(ref('DateTime')), detail: nullable({ type: 'string' }),
    },
  },
  Import: {
    type: 'object', description: 'The reading of the archive of another host, for a service that arrives ([VSP-SVC-18]).',
    required: ['state', 'at', 'detail'],
    properties: { state: { type: 'string', enum: IMPORT_STATES }, at: ref('DateTime'), detail: nullable({ type: 'string' }) },
  },
  ImportRequest: { type: 'object', additionalProperties: false, required: ['source'], properties: { source: ref('HttpsUrl') } },
  ServiceList: {
    type: 'object', required: ['items', 'nextCursor'],
    properties: { items: { type: 'array', items: ref('Service') }, nextCursor: nullable(ref('OpaqueId')) },
  },
  PrepareRequest: {
    type: 'object', additionalProperties: false, required: ['item', 'reference'],
    properties: { item: ref('OpaqueId'), reference: ref('OpaqueId') },
  },
  Prepared: { type: 'object', required: ['id'], properties: { id: ref('OpaqueId') } },
  ChangeRequest: { type: 'object', additionalProperties: false, required: ['item'], properties: { item: ref('OpaqueId') } },
  Event: {
    type: 'object', description: 'An event ([VSP-EVT-1]).',
    required: ['position', 'occurredAt', 'type', 'serviceId', 'data'],
    properties: {
      position: ref('OpaqueId'), occurredAt: ref('DateTime'),
      type: str(`One of: ${EVENT_TYPES.join(', ')}. A client ignores a type it does not know.`),
      serviceId: nullable(ref('OpaqueId')), data: { type: 'object' },
    },
  },
  Events: {
    type: 'object', description: 'The answer of the events call ([VSP-EVT-3]).',
    required: ['items', 'position', 'reset'],
    properties: { items: { type: 'array', items: ref('Event') }, position: nullable(ref('OpaqueId')), reset: { type: 'boolean' } },
  },
};

const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: SCHEMA_ID,
  title: 'Verifiable Service Hosting Provider v5: objects of the API',
  description: 'Normative for the shape of every object of the API ([VSP-SCH-1]). Objects sent by a client refuse an unknown field; objects returned by a provider may carry fields a later minor version adds.',
  $defs: defs,
};

// ---------------------------------------------------------------- OpenAPI
const S = (n) => ({ $ref: `schemas/api.schema.json#/$defs/${n}` });
const json = (n) => ({ content: { 'application/json': { schema: S(n) } } });
const problem = { description: 'An error ([VSP-ERR-2]).', content: { 'application/problem+json': { schema: S('Problem') } } };
const ok = (description, n) => ({ description, ...json(n) });
const idParam = { name: 'id', in: 'path', required: true, schema: S('OpaqueId') };
const limitParam = { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } };
const cursorParam = { name: 'cursor', in: 'query', required: false, schema: S('OpaqueId') };
const pub = { security: [] };
const op = (operationId, summary, rule, extra) => ({ operationId, summary, description: rule, ...extra, responses: { ...extra.responses, default: problem } });
const serviceAction = (operationId, summary, rule) => op(operationId, summary, rule, { parameters: [idParam], responses: { 200: ok('The service.', 'Service') } });

const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'Verifiable Service Hosting Provider API',
    version: '5.0',
    description: 'Built from the JSON Schemas of the Verifiable Service Hosting Provider v5 Specification, which are normative for shapes; the specification is normative for behaviour. Rule identifiers in square brackets refer to it.',
  },
  servers: [{ url: '{base}', description: 'The uri of the serviceEndpoint of an entry of type VerifiableServiceHostingProvider in the DID Document of the provider ([VSP-DISC-1]).', variables: { base: { default: 'https://provider.example/hosting' } } }],
  security: [{ session: [] }],
  components: { securitySchemes: { session: { type: 'http', scheme: 'bearer', description: 'The token of a session ([VSP-AUTH-7]).' } } },
  paths: {
    '/v5/provider': {
      get: op('getProvider', 'Read the signed descriptor', '[VSP-DISC-5]', { ...pub, responses: { 200: { description: 'The descriptor, as a compact JSON Web Signature whose payload is the Descriptor object.', content: { 'application/jose': { schema: S('CompactJws') } } } } }),
    },
    '/v5/catalogue': {
      get: op('getCatalogue', 'Read the catalogue', '[VSP-CAT-3]', { ...pub, parameters: [limitParam, cursorParam], responses: { 200: ok('The catalogue.', 'Catalogue') } }),
    },
    '/v5/catalogue/{id}': {
      get: op('getCatalogueItem', 'Read an item', '[VSP-CAT-3]', { ...pub, parameters: [idParam], responses: { 200: ok('The item.', 'Item') } }),
    },
    '/v5/auth/challenge': {
      post: op('createChallenge', 'Ask for a challenge', '[VSP-AUTH-8]', { ...pub, requestBody: { required: true, ...json('ChallengeRequest') }, responses: { 200: ok('The challenge.', 'Challenge') } }),
    },
    '/v5/auth/token': {
      post: op('createToken', 'Exchange a signature for a token', '[VSP-AUTH-8]', { ...pub, requestBody: { required: true, ...json('TokenRequest') }, responses: { 200: ok('The token and the access of the account.', 'Token') } }),
    },
    '/v5/auth/session': {
      get: op('getSession', 'Read the session', '[VSP-AUTH-8]', { responses: { 200: ok('The session.', 'Session') } }),
      delete: op('deleteSession', 'Sign out', '[VSP-AUTH-8]', { responses: { 204: { description: 'The token is ended.' } } }),
    },
    '/v5/customer': {
      get: op('getCustomer', 'Read the customer account', '[VSP-CUST-7]', { responses: { 200: ok('The account.', 'Customer') } }),
    },
    '/v5/customer/terms': {
      put: op('acceptTerms', 'Accept the terms', '[VSP-CUST-7]', { requestBody: { required: true, ...json('TermsAcceptance') }, responses: { 200: ok('The account.', 'Customer') } }),
    },
    '/v5/customer/close': {
      post: op('closeCustomer', 'Close the customer account', '[VSP-CUST-7]', { responses: { 200: ok('The account.', 'Customer') } }),
    },
    '/v5/services': {
      post: op('prepareService', 'Prepare a service', '[VSP-SVC-2]', {
        requestBody: { required: true, ...json('PrepareRequest') },
        responses: { 201: ok('The id of the service, which is being prepared.', 'Prepared'), 200: ok('The id of the service that already exists for this reference.', 'Prepared') },
      }),
      get: op('listServices', 'List the services', '[VSP-SVC-2]', {
        parameters: [
          limitParam, cursorParam,
          { name: 'state', in: 'query', required: false, explode: true, schema: { type: 'array', items: { type: 'string', enum: SERVICE_STATES } } },
          { name: 'item', in: 'query', required: false, schema: S('OpaqueId') },
          { name: 'reference', in: 'query', required: false, schema: S('OpaqueId') },
        ],
        responses: { 200: ok('The services, most recent first.', 'ServiceList') },
      }),
    },
    '/v5/services/{id}': {
      get: serviceAction('getService', 'Read a service', '[VSP-SVC-2]'),
      patch: op('changeService', 'Change the item of a service', '[VSP-SVC-2]', { parameters: [idParam], requestBody: { required: true, ...json('ChangeRequest') }, responses: { 200: ok('The service.', 'Service') } }),
      delete: op('discardService', 'Discard a service', '[VSP-SVC-2]', { parameters: [idParam], responses: { 204: { description: 'Nothing remains of the service.' } } }),
    },
    '/v5/services/{id}/suspend': { post: serviceAction('suspendService', 'Suspend a service', '[VSP-SVC-2], [VSP-SVC-14]') },
    '/v5/services/{id}/resume': { post: serviceAction('resumeService', 'Resume a service', '[VSP-SVC-2], [VSP-SVC-14]') },
    '/v5/services/{id}/close': { post: serviceAction('closeService', 'Close a service', '[VSP-SVC-2], [VSP-SVC-8]') },
    '/v5/services/{id}/next-identifier': {
      post: serviceAction('prepareNextIdentifier', 'Prepare a next identifier for a service', '[VSP-SVC-2], [VSP-SVC-16]'),
      delete: serviceAction('discardNextIdentifier', 'Discard the next identifier of a service', '[VSP-SVC-2], [VSP-SVC-16]'),
    },
    '/v5/services/{id}/archive': { post: serviceAction('createArchive', 'Ask for an archive of the data of a service', '[VSP-SVC-2], [VSP-SVC-17]') },
    '/v5/services/{id}/import': {
      post: op('importArchive', 'Give a service the archive of another host to read', '[VSP-SVC-2], [VSP-SVC-18]', { parameters: [idParam], requestBody: { required: true, ...json('ImportRequest') }, responses: { 200: ok('The service.', 'Service') } }),
    },
    '/v5/events': {
      get: op('listEvents', 'Read the events', '[VSP-EVT-3]; with `Accept: text/event-stream`, the stream of [VSP-EVT-2]', {
        parameters: [{ name: 'after', in: 'query', required: false, schema: S('OpaqueId') }, limitParam],
        responses: { 200: { description: 'The events.', content: { 'application/json': { schema: S('Events') }, 'text/event-stream': { schema: { type: 'string' } } } } },
      }),
    },
  },
};

// ---------------------------------------------------------------- test vectors
const b64 = (b) => Buffer.from(b).toString('base64');
const b64u = (b) => Buffer.from(b).toString('base64url');

// bech32 (BIP-173)
const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const polymod = (values) => {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= GEN[i];
  }
  return chk >>> 0;
};
const hrpExpand = (hrp) => [...[...hrp].map((c) => c.charCodeAt(0) >>> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)];
const bech32 = (hrp, data5) => {
  const pm = polymod([...hrpExpand(hrp), ...data5, 0, 0, 0, 0, 0, 0]) ^ 1;
  const chk = [0, 1, 2, 3, 4, 5].map((i) => (pm >>> (5 * (5 - i))) & 31);
  return hrp + '1' + [...data5, ...chk].map((d) => CHARSET[d]).join('');
};
const to5 = (bytes) => {
  let acc = 0, bits = 0; const res = [];
  for (const b of bytes) { acc = (acc << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; res.push((acc >>> bits) & 31); } }
  if (bits > 0) res.push((acc << (5 - bits)) & 31);
  return res;
};
// self-checks of the bech32 code
if (bech32('a', []) !== 'a12uel5l') throw new Error('bech32 self-check 1');
if (bech32('cosmos', to5(Buffer.alloc(20))) !== 'cosmos1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnrql8a') throw new Error('bech32 self-check 2');

// secp256k1 test key (for these vectors only)
const N = BigInt('0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141');
const priv = Buffer.from('1e99423a4ed27608a15a2616a2b0e9e52ced330ac530edcc32c8ffc6a526aedd', 'hex');
const ecdh = crypto.createECDH('secp256k1'); ecdh.setPrivateKey(priv);
const pubCompressed = ecdh.getPublicKey(null, 'compressed');
const pubUn = ecdh.getPublicKey(null, 'uncompressed');
const jwk = { kty: 'EC', crv: 'secp256k1', d: b64u(priv), x: b64u(pubUn.subarray(1, 33)), y: b64u(pubUn.subarray(33, 65)) };
const privKey = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
const pubKey = crypto.createPublicKey({ key: { kty: 'EC', crv: 'secp256k1', x: jwk.x, y: jwk.y }, format: 'jwk' });
const ripemd = (b) => { try { return crypto.createHash('ripemd160').update(b).digest(); } catch { return crypto.createHash('rmd160').update(b).digest(); } };
const account = bech32('verana', to5(ripemd(crypto.createHash('sha256').update(pubCompressed).digest())));

const signDoc = (signer, text) => JSON.stringify({
  account_number: '0', chain_id: '', fee: { amount: [], gas: '0' }, memo: '',
  msgs: [{ type: 'sign/MsgSignData', value: { data: b64(Buffer.from(text, 'utf8')), signer } }], sequence: '0',
});
const signArbitrary = (text) => {
  const doc = signDoc(account, text);
  let sig = crypto.sign('sha256', Buffer.from(doc, 'utf8'), { key: privKey, dsaEncoding: 'ieee-p1363' });
  let s = BigInt('0x' + sig.subarray(32).toString('hex'));
  if (s > N / 2n) { s = N - s; sig = Buffer.concat([sig.subarray(0, 32), Buffer.from(s.toString(16).padStart(64, '0'), 'hex')]); }
  if (!crypto.verify('sha256', Buffer.from(doc, 'utf8'), { key: pubKey, dsaEncoding: 'ieee-p1363' }, sig)) throw new Error('signature self-check');
  return { string: text, signDocument: doc, signDocumentSha256: crypto.createHash('sha256').update(doc).digest('hex'), signature: b64(sig) };
};

const audience = 'https://provider.example/hosting';
const corporationId = '42';
const nonce = 'Vt3r9m4pX0aQe7ZkL2nB8sYdH5uCwJ1fTgR6iOqEvMx';
const termsDigest = 'sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC';
const acceptedAt = '2026-12-04T10:12:00Z';
const signIn = signArbitrary(`vsp-auth:${audience}:${corporationId}:${nonce}`);
const acceptance = signArbitrary(`vsp-terms:${audience}:${corporationId}:${termsDigest}:${acceptedAt}`);

// Ed25519 test key of RFC 8037, appendix A
const edJwk = { kty: 'OKP', crv: 'Ed25519', d: 'nWGxne_9WmC6hEr0kuwsxERJxWl7MmkZcDusAxyuf2A', x: '11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo' };
const edPriv = crypto.createPrivateKey({ key: edJwk, format: 'jwk' });
const edPub = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: edJwk.x }, format: 'jwk' });
const edPubJwk = { kty: 'OKP', crv: 'Ed25519', x: edJwk.x };
// The kid is the JWK Thumbprint of the key (RFC 7638, SHA-256): its required members, in lexicographic order.
const kid = b64u(crypto.createHash('sha256').update(JSON.stringify({ crv: edPubJwk.crv, kty: edPubJwk.kty, x: edPubJwk.x })).digest());
if (kid !== 'kPrK_qmxVWaYVA9wwBF6Iuo3vVzz7TxHCTwXBygrS4k') throw new Error('thumbprint self-check (RFC 8037, appendix A.3)');
const jws = (typ, payload) => {
  const header = { alg: 'EdDSA', kid, typ };
  const input = `${b64u(JSON.stringify(header))}.${b64u(JSON.stringify(payload))}`;
  const sig = crypto.sign(null, Buffer.from(input, 'ascii'), edPriv);
  if (!crypto.verify(null, Buffer.from(input, 'ascii'), edPub, sig)) throw new Error('jws self-check');
  return { header, payload, compact: `${input}.${b64u(sig)}` };
};

// ---------------------------------------------------------------- examples
const recommended = {
  msgTypes: ['RecordCredentialIssuance', 'RecordCredentialPresentation', 'TriggerResolver'],
  spendLimit: [{ denom: 'uvna', amount: '20000000' }], period: '86400s', feeSpendLimit: [{ denom: 'uvna', amount: '2000000' }],
};
const vsAccount = bech32('verana', to5(ripemd(Buffer.from('a hosted service account, for the examples only'))));
const descriptorPayload = {
  issuedAt: '2026-12-06T18:00:00Z', apiVersion: '5.0', website: 'https://provider.example/', acceptsNewCustomers: true, acceptsNewServices: true,
  billing: { required: true }, eventStream: true, mcp: 'https://provider.example/hosting/mcp', nextIdentifier: true, archiveFormats: ['vs-agent-5'],
  limits: { requestsPerMinute: 120, preparationTime: '300s', registrationTime: '604800s', closingNotice: '2592000s', dataRetrieval: '2592000s', acceptanceAge: '600s' },
};
const statementPayload = {
  serviceId: 'svc_8c41f0', did: 'did:web:provider.example:w:8c41f0', vsAccount, corporationId,
  issuedAt: '2026-12-06T18:05:00Z', expiresAt: '2026-12-13T18:05:00Z',
};
const descriptorJws = jws('vsp-descriptor+jws', descriptorPayload);
const statementJws = jws('vsp-statement+jws', statementPayload);
const access = { account, corporationId, member: false, delegate: true, msgTypes: ['RegisterVerifiableService', 'UpdateVerifiableService'] };
const item = {
  id: 'wallet-standard', name: 'Wallet', description: 'A verifiable service that holds, presents and verifies credentials for your Corporation.',
  infoUrl: 'https://provider.example/wallet', offered: true, price: { amount: '9.00', currency: 'EUR', period: 'MONTH', text: null }, recommended,
  prerequisites: ['An Organization credential for the service.'],
};
const service = {
  id: 'svc_8c41f0', reference: '0d3f9a52-6c1e-4b7a-9d55-2f0c8a3e7b11', item: 'wallet-standard', corporationId, state: 'PREPARED', reasons: [],
  did: statementPayload.did, nextDid: null, vsAccount, vsId: null, recommended, statement: statementJws.compact,
  expiresAt: '2026-12-13T18:05:00Z', dataUrl: null, archive: null, import: null, createdAt: '2026-12-06T18:00:00Z',
};
const examples = {
  'did-document-provider.json': [null, {
    id: 'did:web:provider.example',
    service: [{ id: 'did:web:provider.example#hosting-provider', type: 'VerifiableServiceHostingProvider', serviceEndpoint: { uri: audience, keys: [edPubJwk] } }],
  }],
  'did-document-hosted-service.json': [null, {
    id: statementPayload.did,
    service: [{ id: `${statementPayload.did}#hosting-provider`, type: 'HostingProvider', serviceEndpoint: 'did:web:provider.example#hosting-provider' }],
  }],
  'endpoint.json': ['Endpoint', { uri: audience, keys: [edPubJwk] }],
  'descriptor.json': ['Descriptor', descriptorPayload],
  'statement.json': ['Statement', statementPayload],
  'challenge-request.json': ['ChallengeRequest', { account, corporationId }],
  'challenge.json': ['Challenge', { nonce, audience, expiresAt: '2026-12-06T18:40:00Z' }],
  'token-request.json': ['TokenRequest', { account, nonce, pubKey: b64(pubCompressed), signature: signIn.signature }],
  'token.json': ['Token', { token: 'b7QxN2c0ZmFkLTk0YjEtNGM2ZS1hZDUxLTRhN2QxZTk2', expiresAt: '2026-12-06T19:30:00Z', access }],
  'session.json': ['Session', { expiresAt: '2026-12-06T19:30:00Z', access }],
  'terms-acceptance.json': ['TermsAcceptance', { digestSri: termsDigest, acceptedAt, pubKey: b64(pubCompressed), signature: acceptance.signature }],
  'customer.json': ['Customer', {
    corporationId, state: 'ACTIVE', reasons: [],
    terms: { digestSri: termsDigest, current: true, acceptedAt, statement: acceptance.string, account, pubKey: b64(pubCompressed), signature: acceptance.signature },
    billing: { status: 'OK', url: 'https://provider.example/billing' },
  }],
  'customer-new.json': ['Customer', { corporationId, state: 'NEW', reasons: [], terms: null, billing: { status: 'NOT_SET', url: 'https://provider.example/billing' } }],
  'catalogue.json': ['Catalogue', { name: 'Provider Example, Europe', description: 'Wallets and agents hosted in the European Union.', items: [item], nextCursor: null }],
  'prepare-request.json': ['PrepareRequest', { item: 'wallet-standard', reference: service.reference }],
  'prepared.json': ['Prepared', { id: 'svc_8c41f0' }],
  'service-preparing.json': ['Service', { ...service, state: 'PREPARING', did: null, vsAccount: null, recommended: null, statement: null, expiresAt: null }],
  'service-prepared.json': ['Service', service],
  'service-suspended.json': ['Service', {
    ...service, state: 'SUSPENDED', vsId: '1207', statement: null, expiresAt: '2027-01-20T09:00:00Z',
    reasons: [{ code: 'PAYMENT_REQUIRED', detail: 'Invoice 2026-118 is unpaid.' }],
  }],
  'service-closed.json': ['Service', { ...service, state: 'CLOSED', vsId: '1207', statement: null, expiresAt: '2027-02-19T09:00:00Z', dataUrl: 'https://provider.example/data/svc_8c41f0' }],
  'service-list.json': ['ServiceList', { items: [service], nextCursor: null }],
  'service-next-identifier.json': ['Service', { ...service, state: 'ACTIVE', vsId: '1207', statement: null, expiresAt: null, nextDid: 'did:web:provider.example:w:8c41f0-2' }],
  'service-archive.json': ['Service', {
    ...service, state: 'ACTIVE', vsId: '1207', statement: null, expiresAt: null,
    archive: { state: 'READY', format: 'vs-agent-5', url: 'https://provider.example/archives/Qm3x9Jt0aW7ZkL2nB8sYdH5uCwJ1fTgR6iOqEvMxVt3', expiresAt: '2027-03-02T10:00:00Z', detail: null },
  }],
  'import-request.json': ['ImportRequest', { source: 'https://former-host.example/archives/Qm3x9Jt0aW7ZkL2nB8sYdH5uCwJ1fTgR6iOqEvMxVt3' }],
  'service-import.json': ['Service', { ...service, state: 'ACTIVE', vsId: '1207', statement: null, expiresAt: null, import: { state: 'READ', at: '2027-03-01T10:12:00Z', detail: null } }],
  'change-request.json': ['ChangeRequest', { item: 'wallet-pro' }],
  'events.json': ['Events', {
    items: [{ position: '000000000042', occurredAt: '2026-12-06T18:05:00Z', type: 'service.state', serviceId: 'svc_8c41f0', data: { state: 'PREPARED' } }],
    position: '000000000042', reset: false,
  }],
  'problem-payment-required.json': ['Problem', {
    type: 'urn:verana:vsp:error:payment-required', status: 402, title: 'Payment required', detail: 'The service cannot be resumed while a payment is due.',
    reasons: [{ code: 'PAYMENT_REQUIRED', detail: 'Invoice 2026-118 is unpaid.' }],
  }],
  'problem-causes-hold.json': ['Problem', {
    type: 'urn:verana:vsp:error:causes-hold', status: 409, title: 'Causes hold', detail: 'Two services are still open.',
    reasons: [{ code: 'SERVICES_OPEN', detail: 'Close these services first.', services: ['svc_8c41f0', 'svc_22b7aa'] }],
  }],
  'problem-invalid-content.json': ['Problem', {
    type: 'urn:verana:vsp:error:invalid-content', status: 422, title: 'Invalid content', detail: 'The terms accepted are not the ones in force.',
    violations: [{ path: '/digestSri', message: 'This is not the digest of the terms in force.' }],
  }],
};

const vectors = {
  description: 'Test vectors of the Verifiable Service Hosting Provider v5 Specification. The keys below are published: they MUST NOT be used for anything else.',
  signedMessages: {
    rule: '[VSP-AUTH-5]',
    key: { curve: 'secp256k1', privateKeyHex: priv.toString('hex'), pubKey: b64(pubCompressed), addressPrefix: 'verana', account },
    signIn: { rule: '[VSP-AUTH-1]', audience, corporationId, nonce, ...signIn },
    termsAcceptance: { rule: '[VSP-CUST-2]', audience, corporationId, digestSri: termsDigest, acceptedAt, ...acceptance },
    note: 'A signature is not unique: an implementation checks that it verifies these signatures, not that it produces the same bytes.',
  },
  signedObjects: {
    rule: '[VSP-DISC-4], [VSP-SVC-4]',
    key: { algorithm: 'EdDSA', curve: 'Ed25519', source: 'RFC 8037, appendix A', privateKeyJwk: edJwk, publicKeyJwk: edPubJwk, kid, kidRule: 'The JWK Thumbprint of the public key (RFC 7638, SHA-256).' },
    descriptor: descriptorJws,
    statement: statementJws,
  },
};

// ---------------------------------------------------------------- write
const write = (rel, obj) => {
  const f = path.join(out, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(obj, null, 2) + '\n');
};
write('schemas/api.schema.json', schema);
write('openapi.json', openapi);
for (const [name, [, value]] of Object.entries(examples)) write(`examples/${name}`, value);
write('test-vectors.json', vectors);
fs.writeFileSync(path.join(out, 'examples/index.json'), JSON.stringify(Object.fromEntries(Object.entries(examples).map(([n, [d]]) => [n, d])), null, 2) + '\n');
console.log('written; account', account);
