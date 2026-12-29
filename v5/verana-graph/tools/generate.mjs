// Source of schemas/api.schema.json of the Verana Graph v5 Specification ([TG-SCH]).
// The file is generated: change this script, not the file, then run
//   node tools/generate.mjs .
// from v5/verana-graph. It needs Node.js 20 or later and no package.
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('usage: node tools/generate.mjs <directory of the spec>');

const SCHEMA_ID = 'https://verana.io/schemas/v5/verana-graph/api.schema.json';
const ref = (n) => ({ $ref: `#/$defs/${n}` });
const nullable = (s) => ({ anyOf: [s, { type: 'null' }] });
const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const bool = (description) => ({ type: 'boolean', description });
const num = (description, extra = {}) => ({ type: 'number', description, ...extra });
const arr = (items, description) => ({ type: 'array', items, ...(description ? { description } : {}) });
// An object the graph returns: every listed field is required, and more are allowed ([TG-SCH-1]).
const sent = (description, properties, optional = []) => ({
  type: 'object',
  description,
  required: Object.keys(properties).filter((k) => !optional.includes(k)),
  properties,
});
// An object a client sends: no field the schema does not define ([TG-SCH-1]).
const received = (description, properties, required = []) => ({
  type: 'object',
  description,
  additionalProperties: false,
  required,
  properties,
});

const ESSENTIAL = ['SERVICE', 'ORGANIZATION', 'PERSONA'];
const ECS_KINDS = [...ESSENTIAL, 'USER_AGENT', 'BADGE'];
const CONTROLLER_KINDS = ['ORGANIZATION', 'PERSONA'];
const ROLES = ['ECOSYSTEM', 'ISSUER_GRANTOR', 'ISSUER', 'VERIFIER_GRANTOR', 'VERIFIER', 'HOLDER'];
const STATES = ['PENDING', 'FUTURE', 'ACTIVE', 'BARRED', 'REVOKED', 'SLASHED', 'EXPIRED', 'WITHDRAWN', 'GENESIS_REMOVED'];
const NODE_TYPES = ['VerifiableService', 'Corporation', 'Ecosystem', 'CredentialSchema', 'Credential', 'Participation', 'Accreditation', 'ServiceEndpoint'];
const SURFACES = ['VerifiableService', 'Ecosystem', 'Corporation', 'CredentialSchema', 'ServiceEndpoint'];
const QUERIES = ['A2', 'A5', 'A6', 'A8', 'B1', 'F1', 'G1'];
const ERROR_CODES = ['invalid-request', 'unknown-query', 'unknown-filter', 'unknown-group', 'invalid-cursor', 'not-found', 'too-large', 'rate-limited', 'internal', 'unavailable'];
const GROUPS = {
  VerifiableService: ['service', 'controller', 'corporation', 'endpoints', 'ecosystems', 'accreditations', 'credentials', 'statistics'],
  Ecosystem: ['serviceCard', 'corporation', 'accreditations', 'statistics', 'governance', 'schemas'],
  Corporation: ['serviceCard', 'trustDeposit', 'governance', 'ecosystems', 'services'],
  CredentialSchema: ['schema', 'declaration', 'ecosystem', 'accreditations', 'statistics', 'jsonSchema'],
  ServiceEndpoint: ['serviceCard'],
};

const id = ref('RegistryId');
const time = ref('DateTime');
const idOnly = (key, what) => sent(`${what}, by its id alone: the graph does not hold it ([TG-QRY-3]).`, { [key]: id });
const orId = (name, key, what) => ({ anyOf: [ref(name), idOnly(key, what)] });
const serviceRef = orId('ServiceRef', 'vsId', 'A service');
const schemaRef = orId('SchemaRef', 'id', 'A credential schema');
const ecosystemRef = orId('EcosystemRef', 'id', 'An ecosystem');
const endpointValue = { description: 'The `serviceEndpoint` of the service entry, verbatim.', anyOf: [{ type: 'string' }, { type: 'object' }, { type: 'array' }] };
const endpointType = { description: 'The `type` of the service entry.', anyOf: [{ type: 'string' }, arr({ type: 'string' })] };
const byRole = { type: 'object', description: 'Role to number.', additionalProperties: { type: 'number' } };
const depositFields = {
  tu: nullable(ref('Decimal')),
  slashCount: nullable(num('Number of slashes.')),
  barred: nullable(bool('The deposit carries a slash debt or is excluded.')),
  excluded: nullable(bool('The corporation is excluded.')),
};
const governance = nullable(sent('The active version of a governance framework.', {
  version: num('Its version.'),
  activeSince: nullable(time),
  documents: arr(sent('A document.', { language: str('Its language.'), url: str('Its address.'), digestSri: str('Its digest.') })),
}));
const schemaItem = sent('A schema of an ecosystem.', { id, title: nullable(str('Its title.')), ecsKind: nullable(ref('EcsKind')), archived: bool('Archived.') });
const serviceGroup = nullable(sent('What the Service credential states ([TG-FCT-10]).', {
  selfIssued: bool('The Service credential is self-issued.'),
  name: nullable(str('`name`.')),
  type: nullable(str('`type`.')),
  description: nullable(str('`description`.')),
  logoUri: nullable(str('`logoUri`.')),
  logoDigestSri: nullable(str('`logoDigestSri`.')),
  minimumAgeRequired: nullable(num('`minimumAgeRequired`.')),
}));
const controllerGroup = nullable(sent('What the identity credential states ([TG-FCT-10]).', {
  kind: { enum: CONTROLLER_KINDS },
  vsId: id,
  name: nullable(str('Organization `legalName`, or Persona `name`.')),
  logoUri: nullable(str('Organization `logoUri`, or Persona `avatarUri`.')),
  logoDigestSri: nullable(str('The digest of that image.')),
  country: nullable(str('Organization `legalAddress.country`, or Persona `controllerCountryCode`.')),
  registrationAuthorityId: nullable(str('Organization `registrationAuthorityId`.')),
  registrationAuthorityEntityId: nullable(str('Organization `registrationAuthorityEntityId`.')),
  evidenceBasis: nullable(str('Organization `evidenceBasis`.')),
  legalAddress: nullable({ type: 'object', description: 'Organization `legalAddress`, verbatim.' }),
}));
const corporationGroup = sent('A corporation and its trust deposit ([TG-FCT-10]).', { id, ...depositFields });
const serviceCard = sent('A service as a card ([TG-FCT-10]).', {
  vsId: id,
  did: ref('Did'),
  trusted: bool('[TG-TRUST-6].'),
  service: serviceGroup,
  controller: controllerGroup,
});
const counters = { issued: num('Credential issuances recorded.'), verified: num('Credential presentations recorded.') };
const statistics = sent('The counters of the indexer ([TG-FCT-10]).', counters);
const accreditationCounts = sent('Accreditations whose `accreditationState` is `ACTIVE`.', { total: num('Their number.'), byRole });

const serviceInput = {
  vsId: id,
  did: ref('Did'),
};
const oneService = { oneOf: [{ required: ['vsId'] }, { required: ['did'] }] };
const input = (properties, required = [], withService = true) => ({
  type: 'object',
  additionalProperties: false,
  properties: { ...(withService ? serviceInput : {}), ...properties },
  required,
  ...(withService ? oneService : {}),
});
const nodeKey = sent('A node of the graph.', {
  type: { enum: NODE_TYPES },
  id: { description: 'The key of the node.', anyOf: [{ type: 'string' }, sent('The key of a credential (`vsId`, `digestSri`), of a service endpoint (`vsId`, `id`), or of a participation (`vsId`, `schemaId`, `role`).', { vsId: id, digestSri: { type: 'string' }, id: { type: 'string' }, schemaId: id, role: ref('Role') }, ['digestSri', 'id', 'schemaId', 'role'])] },
});
const INPUTS = {
  A2: input({}),
  A5: input({ ecsKind: { enum: ESSENTIAL }, schemaId: id, claims: { type: 'boolean' } }),
  A6: input({ ecsKind: { enum: ESSENTIAL }, schemaId: id }),
  A8: input({}),
  B1: input({ digestSri: { type: 'string' } }, ['digestSri']),
  F1: input({ from: { ...nodeKey, additionalProperties: false }, to: { ...nodeKey, additionalProperties: false } }, ['from', 'to'], false),
  G1: input({ accreditationId: id }, ['accreditationId'], false),
};
const OUTPUTS = { A2: 'GoverningChain', A5: 'PresentedCredentials', A6: 'IssuedCredentials', A8: 'TrustChain', B1: 'IssuerChain', F1: 'ShortestPath', G1: 'ValidatorChain' };

const snippet = (surface, description, core, groups) => {
  const s = sent(description, { ...core, ...groups }, Object.keys(groups));
  if (Object.keys(groups).join() !== GROUPS[surface].join()) throw new Error(`groups of ${surface}`);
  return s;
};

const defs = {
  RegistryId: str('An id of the registry or a block height, as a decimal string ([TG-GEN-4]).', { pattern: '^(0|[1-9][0-9]*)$' }),
  DateTime: str('A datetime in UTC ([TG-GEN-4]).', { pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]{3}|\\.[0-9]{6}|\\.[0-9]{9})?Z$' }),
  Decimal: str('A trust unit amount ([TG-GEN-4]).', { pattern: '^[0-9]+\\.[0-9]{18}$' }),
  Did: str('A DID, or the identifier of an entry that is not a DID.', { minLength: 1, maxLength: 2048 }),
  EcsKind: { description: 'The essential schema of [ECS-EC] a schema is.', enum: ECS_KINDS },
  Role: { description: 'The role of an accreditation.', enum: ROLES },
  AccreditationState: { description: 'The state of an accreditation, as the indexer derives it.', enum: STATES },
  Failure: sent('Why a service or a credential is not trusted ([TG-TRUST-7]).', { rule: str('The rule that does not hold.'), code: str('The code of the failure.') }),

  ServiceRef: sent('A service ([TG-QRY-3]).', {
    vsId: id,
    did: ref('Did'),
    trusted: bool('[TG-TRUST-6].'),
    serviceName: nullable(str('`name` of its Service credential.')),
    controllerName: nullable(str('Organization `legalName`, or Persona `name`, of its identity credential.')),
    controllerKind: nullable({ enum: CONTROLLER_KINDS }),
  }),
  CredentialRef: sent('A credential ([TG-QRY-3]).', {
    id: nullable(str('The `id` of the credential.')),
    digestSri: str('Its identity ([TG-MODEL-3]).'),
    ecsKind: nullable({ enum: ESSENTIAL }),
    schemaId: nullable(id),
    issuedAtTime: nullable(time),
    expiresAtTime: nullable(time),
    trusted: bool('[TG-TRUST-7].'),
    failure: nullable(ref('Failure')),
  }),
  CorporationRef: sent('A corporation ([TG-QRY-3]).', { id, service: serviceRef }),
  EcosystemRef: sent('An ecosystem ([TG-QRY-3]).', { id, archived: bool('Archived.'), service: serviceRef }),
  SchemaRef: sent('A credential schema ([TG-QRY-3]).', { id, title: nullable(str('Its title.')), ecsKind: nullable(ref('EcsKind')), archived: bool('Archived.') }),
  AccreditationRef: sent('An accreditation ([TG-QRY-3]).', { id, role: ref('Role'), schemaId: id, ecosystemId: id, accreditationState: ref('AccreditationState'), service: serviceRef }),
  Link: sent('A link of a trust chain ([TG-QRY-4]).', { credential: ref('CredentialRef'), presentedBy: serviceRef, issuedBy: serviceRef }),

  GoverningChain: sent('Output of `A2`.', {
    service: ref('ServiceRef'),
    corporation: orId('CorporationRef', 'id', 'A corporation'),
    ecosystems: arr({ allOf: [ecosystemRef, sent('The roles held.', { roles: arr(ref('Role')) })] }),
  }),
  PresentedCredentials: sent('Output of `A5`.', {
    items: arr(sent('A credential the service presents.', {
      credential: ref('CredentialRef'),
      issuedBy: nullable(serviceRef),
      schema: nullable(schemaRef),
      ecosystem: nullable(ecosystemRef),
      claims: nullable({ type: 'object', description: 'The `credentialSubject`; `null` unless the input asks for it.' }),
    })),
  }),
  IssuedCredentials: sent('Output of `A6`.', {
    items: arr(sent('A credential the service issued.', { credential: ref('CredentialRef'), presentedBy: serviceRef, schema: nullable(schemaRef) })),
  }),
  TrustChain: sent('Output of `A8`.', {
    service: ref('ServiceRef'),
    corporationId: id,
    expiresAtTime: nullable(time),
    failure: nullable(ref('Failure')),
    links: arr(ref('Link')),
    complete: bool('The walk entered every service the derivation depends on ([TG-QRY-4]).'),
  }),
  IssuerChain: sent('Output of `B1`.', {
    credential: ref('CredentialRef'),
    presentedBy: ref('ServiceRef'),
    issuedBy: nullable(serviceRef),
    schema: nullable(schemaRef),
    ecosystem: nullable(ecosystemRef),
    links: arr(ref('Link')),
    complete: bool('[TG-QRY-4].'),
  }),
  ValidatorChain: sent('Output of `G1`.', {
    accreditations: arr(orId('AccreditationRef', 'id', 'An accreditation')),
    complete: bool('`false` when an entry above is one the graph does not hold.'),
  }),
  ShortestPath: sent('Output of `F1`.', {
    path: nullable(arr(sent('A step.', { node: nodeKey, edge: nullable(str('The label of the edge that leads to the node; `null` for the first.')) }))),
  }),

  TraverseRequest: {
    ...received('The body of a walk ([TG-QRY-1]).', {
      query: { enum: QUERIES },
      input: { type: 'object' },
      limit: { type: 'integer', minimum: 1, maximum: 1024 },
      cursor: { type: 'string', minLength: 1, maxLength: 4096 },
    }, ['query', 'input']),
    allOf: QUERIES.map((q) => ({ if: { properties: { query: { const: q } }, required: ['query'] }, then: { properties: { input: INPUTS[q] } } })),
  },
  TraverseResponse: {
    ...sent('The answer of a walk ([TG-QRY-1]).', {
      query: { enum: QUERIES },
      atBlock: id,
      evaluatedAtTime: time,
      output: { type: 'object' },
      nextCursor: nullable({ type: 'string' }),
    }),
    allOf: QUERIES.map((q) => ({ if: { properties: { query: { const: q } }, required: ['query'] }, then: { properties: { output: ref(OUTPUTS[q]) } } })),
  },

  FilterValue: {
    description: 'A scalar (equal), a list (any of), or one operator ([TG-FCT-3]).',
    anyOf: [
      ref('Scalar'),
      arr(ref('Scalar')),
      {
        type: 'object',
        additionalProperties: false,
        minProperties: 1,
        maxProperties: 1,
        properties: {
          eq: ref('Scalar'),
          in: { ...arr(ref('Scalar')), minItems: 1 },
          prefix: { type: 'string', minLength: 1 },
          range: { type: 'object', additionalProperties: false, minProperties: 1, properties: Object.fromEntries(['gt', 'gte', 'lt', 'lte'].map((k) => [k, { type: ['number', 'string'] }])) },
          contains: ref('Scalar'),
          containsAny: { ...arr(ref('Scalar')), minItems: 1 },
        },
      },
    ],
  },
  Scalar: { type: ['string', 'number', 'boolean'] },
  SearchRequest: {
    ...received('The body of a search ([TG-FCT-1]).', {
      surface: { enum: SURFACES },
      filters: { type: 'object', additionalProperties: ref('FilterValue') },
      credentials: {
        type: 'array',
        minItems: 1,
        maxItems: 8,
        items: received('A condition on a credential the service presents ([TG-FCT-3]).', {
          schemaId: id,
          issuerVsId: id,
          claims: { type: 'object', minProperties: 1, additionalProperties: ref('FilterValue') },
        }, ['schemaId']),
      },
      freeText: { type: 'string', maxLength: 512 },
      textScope: {
        description: 'The ecosystems whose credentials the free text is matched in ([TG-FCT-4]).',
        anyOf: [
          { const: 'ANY' },
          { type: 'object', additionalProperties: false, minProperties: 1, properties: { ecosystemIds: { ...arr(id), minItems: 1 }, schemaIds: { ...arr(id), minItems: 1 } } },
        ],
      },
      trust: { enum: ['TRUSTED', 'UNTRUSTED', 'ANY'] },
      includeArchived: { type: 'boolean' },
      snippet: { type: 'object', additionalProperties: { type: 'boolean' } },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
      cursor: { type: 'string', minLength: 1, maxLength: 4096 },
    }, ['surface']),
    allOf: SURFACES.map((s) => ({ if: { properties: { surface: { const: s } }, required: ['surface'] }, then: { properties: { snippet: { propertyNames: { enum: GROUPS[s] } }, ...(s === 'VerifiableService' ? {} : { credentials: false }) } } })),
  },
  Hit: sent('A hit ([TG-FCT-9]).', { score: num('Its score.'), snippet: { type: 'object' }, highlights: arr({ type: 'string' }) }),
  SearchResponse: {
    ...sent('The answer of a search ([TG-FCT-9]).', {
      surface: { enum: SURFACES },
      atBlock: id,
      evaluatedAtTime: time,
      totalCount: num('The number of hits over all pages.'),
      hits: arr(ref('Hit')),
      facets: { type: 'object', additionalProperties: arr(sent('A value and the number of hits that have it.', { value: ref('Scalar'), count: num('Hits.') })) },
      nextCursor: nullable({ type: 'string' }),
    }),
    allOf: SURFACES.map((s) => ({
      if: { properties: { surface: { const: s } }, required: ['surface'] },
      then: { properties: { hits: arr({ properties: { snippet: ref(`${s}Snippet`) } }) } },
    })),
  },

  VerifiableServiceSnippet: snippet('VerifiableService', 'The snippet of a service ([TG-FCT-10]).', {
    vsId: id,
    did: ref('Did'),
    trusted: bool('[TG-TRUST-6].'),
    isCorporation: bool('It identifies a corporation.'),
    isEcosystem: bool('It identifies at least one ecosystem.'),
  }, {
    service: serviceGroup,
    controller: controllerGroup,
    corporation: corporationGroup,
    endpoints: arr(sent('A service endpoint.', { id: { type: 'string' }, type: endpointType, serviceEndpoint: endpointValue })),
    ecosystems: arr(sent('An ecosystem the service identifies.', { id, archived: bool('Archived.'), schemas: arr(schemaItem) })),
    accreditations: sent('Its accreditations whose `accreditationState` is `ACTIVE`.', {
      total: num('Their number.'),
      byRole,
      entries: arr(sent('An accreditation.', { id, role: ref('Role'), schemaId: id, schemaTitle: nullable({ type: 'string' }), ecosystemId: id, ...counters })),
    }),
    credentials: sent('The credentials it presents that are not essential.', {
      total: num('Their number.'),
      entries: arr(sent('A credential.', {
        id: nullable({ type: 'string' }),
        schemaId: nullable(id),
        schemaTitle: nullable({ type: 'string' }),
        ecosystemId: nullable(id),
        issuerVsId: nullable(id),
        trusted: bool('[TG-TRUST-7].'),
        claims: { type: 'object' },
      })),
    }),
    statistics,
  }),
  EcosystemSnippet: snippet('Ecosystem', 'The snippet of an ecosystem ([TG-FCT-10]).', { id, archived: bool('Archived.') }, {
    serviceCard,
    corporation: corporationGroup,
    accreditations: accreditationCounts,
    statistics,
    governance,
    schemas: arr(schemaItem),
  }),
  CorporationSnippet: snippet('Corporation', 'The snippet of a corporation ([TG-FCT-10]).', { id }, {
    serviceCard,
    trustDeposit: sent('Its account and its trust deposit.', { policyAddress: str('Its account.'), ...depositFields }),
    governance,
    ecosystems: sent('The ecosystems it controls.', { total: num('Their number.'), entries: arr(sent('An ecosystem.', { id, archived: bool('Archived.') })) }),
    services: sent('The services it owns.', { total: num('Their number.'), entries: arr(sent('A service.', { vsId: id, did: ref('Did'), trusted: bool('[TG-TRUST-6].') })) }),
  }),
  CredentialSchemaSnippet: snippet('CredentialSchema', 'The snippet of a credential schema ([TG-FCT-10]).', { id, archived: bool('Archived.') }, {
    schema: sent('What the schema is.', {
      title: nullable(str('Its title.')),
      description: nullable(str('Its description.')),
      ecsKind: nullable(ref('EcsKind')),
      jsonSchemaId: str('Its reference, `vpr:verana:<vpr id>:cs:<id>`.'),
      jsonSchemaDigestSri: str('The digest of its JSON Schema.'),
    }),
    declaration: sent('Its declaration and its onboarding modes, with the names of the registry.', Object.fromEntries(
      ['subjectKind', 'presentationMode', 'credentialFormat', 'credentialAnchoring', 'issuerOnboardingMode', 'verifierOnboardingMode', 'holderOnboardingMode'].map((k) => [k, { type: 'string' }]),
    )),
    ecosystem: sent('The ecosystem that owns it.', { id, archived: bool('Archived.') }),
    accreditations: accreditationCounts,
    statistics,
    jsonSchema: str('The stored JSON Schema.'),
  }),
  ServiceEndpointSnippet: snippet('ServiceEndpoint', 'The snippet of a service endpoint ([TG-FCT-10]).', {
    vsId: id,
    id: { type: 'string' },
    type: endpointType,
    serviceEndpoint: endpointValue,
  }, { serviceCard }),

  Status: sent('The answer of the status call ([TG-STATUS-1]).', {
    appVersion: str('The release of the graph.'),
    specVersion: str('The version of the specification it implements.'),
    chainId: str('`chain_id` of the indexer.'),
    vprId: str('`vpr_id` of the indexer.'),
    ready: bool('The bootstrap has ended.'),
    lastAppliedBlock: nullable(id),
    lastAppliedTime: nullable(time),
    indexerBlock: nullable(id),
    blockIntervalMs: num('The expected block interval, in milliseconds.'),
    ecosystemList: nullable(arr(id)),
  }),
  ReadyMessage: sent('The first message of the block progress subscription ([TG-STATUS-2]).', { type: { const: 'ready' }, block: id, blockTime: time, blockIntervalMs: num('The expected block interval, in milliseconds.') }),
  BlockMessage: sent('A block applied ([TG-STATUS-2]).', { type: { const: 'block' }, block: id, blockTime: time }),
  Problem: sent('An error ([TG-ERR-1]).', {
    type: { enum: ERROR_CODES.map((c) => `urn:verana:graph:error:${c}`) },
    status: { type: 'integer', minimum: 400, maximum: 599 },
    title: str('A short name of the type.'),
    detail: str('What happened this time.'),
  }),
};

const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: SCHEMA_ID,
  title: 'Verana Graph v5 API',
  description: 'The objects of the API of the Verana Graph v5 Specification. Generated by tools/generate.mjs.',
  $defs: defs,
};

fs.mkdirSync(path.join(out, 'schemas'), { recursive: true });
fs.writeFileSync(path.join(out, 'schemas', 'api.schema.json'), `${JSON.stringify(schema, null, 2)}\n`);
console.log(`schemas/api.schema.json: ${Object.keys(defs).length} definitions`);
