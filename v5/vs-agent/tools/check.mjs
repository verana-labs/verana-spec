// Compares the generated files of the VS Agent v5 Specification with the text of spec.md.
// Run it after tools/generate.mjs, from v5/vs-agent:
//   node tools/check.mjs .
// It needs Node.js 20 or later and no package. It exits with status 1 when it finds a difference.
// It checks four things:
//   1. The calls: each call that spec.md names in bold is an operation of openapi.json, and the reverse.
//      The statement of the rule of an operation gives its name, its method, its path and its query parameters.
//   2. The enumerations: each value of an enumeration of a schema is in the statement of its rule.
//   3. The tables: each first cell of a table of values is a value of the schema, and the reverse.
//   4. The members: each member of an object of a schema is in the statement of the rule of the object.
// It does not validate an example against a schema: use a JSON Schema 2020-12 validator for that.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/check.mjs <directory of v5/vs-agent>');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const json = (f) => JSON.parse(read(f));

const spec = read('spec.md');
const body = spec.slice(0, spec.indexOf('## Appendix A'));
const lines = body.split('\n');
const problems = [];
const fail = (m) => problems.push(m);

// The text of a rule: its statement, with the list and the table that follow it.
const ruleText = new Map();
{
  let id = null;
  for (const line of lines) {
    const m = line.match(/^- \[(VSA-[A-Z0-9-]+)\] /);
    if (m) { id = m[1]; ruleText.set(id, line); continue; }
    if (/^#{1,4} /.test(line)) { id = null; continue; }
    if (id) ruleText.set(id, `${ruleText.get(id)}\n${line}`);
  }
}
const text = (...ids) => ids.map((id) => {
  if (!ruleText.has(id)) fail(`spec.md has no rule ${id}`);
  return ruleText.get(id) ?? '';
}).join('\n');
const ticks = (t) => new Set([...t.matchAll(/`([^`]+)`/g)].map((m) => m[1]));
// A member is named when the text has it in backticks, alone or inside a larger backticked form.
const names = (t) => {
  const s = new Set();
  for (const tick of ticks(t)) for (const w of tick.matchAll(/[A-Za-z][A-Za-z0-9]*/g)) s.add(w[0]);
  return s;
};
// A value is given when the text has it in backticks, alone or inside a larger backticked form.
const values = (t) => {
  const s = ticks(t);
  for (const tick of [...s]) for (const w of tick.matchAll(/[A-Za-z][A-Za-z0-9_.-]*/g)) s.add(w[0]);
  return s;
};
const section = (prefix) => [...ruleText].filter(([id]) => id.startsWith(prefix)).map(([, t]) => t).join('\n');

// ---------------------------------------------------------------- 1. the calls
const openapi = json('openapi.json');
const ops = [];
for (const [p, item] of Object.entries(openapi.paths)) {
  for (const [method, op] of Object.entries(item)) {
    if (method === 'servers') continue;
    ops.push({ id: op.operationId, method: method.toUpperCase(), path: p, tag: op.tags[0], rule: op.description.slice(1, -1),
      query: (op.parameters ?? []).filter((q) => q.in === 'query').map((q) => q.name) });
  }
}
const callNames = (t) => new Set([...t.matchAll(/\*\*([a-z]+[A-Z][A-Za-z0-9]*)\.?\*\*/g)].map((m) => m[1]));
const SECTIONS = { administration: 'VSA-ADM-', 'tenant-management': 'VSA-TEN-', application: 'VSA-APP-' };
const allOps = new Set(ops.map((o) => o.id));
for (const [tag, prefix] of Object.entries(SECTIONS)) {
  const inSpec = callNames(section(prefix));
  const inApi = new Set(ops.filter((o) => o.tag === tag).map((o) => o.id));
  for (const n of inApi) if (!inSpec.has(n)) fail(`calls: openapi.json has ${n} (${tag}), which no rule of ${prefix}* names in bold`);
  for (const n of inSpec) if (!allOps.has(n)) fail(`calls: ${prefix}* names **${n}**, which openapi.json does not list`);
}
// The query parameters of countFlows are those of listFlows ([VSA-ADM-FLOW-5]).
const QUERY_FROM = { countFlows: ['VSA-ADM-FLOW-4'] };
for (const o of ops) {
  const t = text(o.rule);
  if (!callNames(t).has(o.id)) fail(`calls: ${o.rule} does not name **${o.id}**`);
  if (!new RegExp(`\`${o.method}\\b`).test(t)) fail(`calls: ${o.rule} does not give the method ${o.method} of ${o.id}`);
  // The statement gives the path, in full or by its last segments after "...".
  const local = o.path.replace(/^\/v5\/tenants\/\{tenantId\}(?=\/(channels|invitations|didcomm|anoncreds))/, '{app}');
  const given = [...ticks(t)].map((c) => c.replace(/^(GET|POST|PUT|DELETE) /, '').replace(/^\{base\}/, ''));
  const found = given.some((c) => c === local
    || (c.startsWith('.../') && local.endsWith(c.slice(3)))
    || (c.startsWith('/') && local === `{app}/didcomm${c}`));
  if (!found) fail(`calls: ${o.rule} does not give the path ${o.path} of ${o.id}`);
  const known = ticks(`${t}\n${text(...(QUERY_FROM[o.id] ?? []))}`);
  for (const q of o.query) if (!known.has(q)) fail(`calls: ${o.rule} does not name the query parameter ${q} of ${o.id}`);
}

// ---------------------------------------------------------------- 2 and 3. the enumerations and the tables
const schemas = { admin: json('schemas/admin.schema.json'), tenancy: json('schemas/tenancy.schema.json'), application: json('schemas/application.schema.json') };
const at = (file, pointer) => {
  let node = schemas[file].$defs;
  for (const k of pointer.split('/')) {
    node = node?.[k];
    if (node === undefined) { fail(`enumerations: ${file} has no ${pointer}`); return undefined; }
  }
  return node;
};
const enumOf = (file, pointer) => {
  let node = at(file, pointer);
  if (node?.anyOf) node = node.anyOf.find((s) => s.enum);
  if (node?.items) node = node.items;
  if (!node?.enum) { fail(`enumerations: ${file} ${pointer} is not an enumeration`); return []; }
  return node.enum;
};
const listed = (file, pointer) => (at(file, pointer)?.description ?? '').replace(/^One of: /, '').split(/[,.] /)[0] && (at(file, pointer)?.description ?? '')
  .replace(/^One of: /, '').replace(/[.,] (A caller|A client|or the type).*$/, '').split(', ');
// [file, pointer to the enumeration, the rules whose text gives the values]
const ENUMS = [
  ['admin', 'FlowSummary/properties/type', ['VSA-ADM-FLOW-1']],
  ['admin', 'FlowSummary/properties/role', ['VSA-ADM-FLOW-1']],
  ['admin', 'FlowSummary/properties/status', ['VSA-ADM-FLOW-1']],
  ['admin', 'Step/properties/key', ['VSA-ADM-FLOW-3']],
  ['admin', 'Step/properties/state', ['VSA-ADM-FLOW-1']],
  ['admin', 'FlowSummary/properties/channel', ['VSA-ADM-FLOW-1']],
  ['admin', 'Link/properties/kind', ['VSA-ADM-FLOW-1']],
  ['admin', 'TimelineItem/properties/kind', ['VSA-ADM-FLOW-1']],
  ['admin', 'TimelineItem/properties/direction', ['VSA-ADM-FLOW-1']],
  ['admin', 'TimelineItem/properties/outcome', ['VSA-ADM-FLOW-1']],
  ['admin', 'OutcomeItem/properties/result', ['VSA-ADM-FLOW-15']],
  ['admin', 'Block/properties/reason', ['VSA-ADM-BLOCK-1']],
  ['admin', 'TaskSummary/properties/kind', ['VSA-ADM-TASK-2']],
  ['admin', 'TaskSummary/properties/actions', ['VSA-ADM-TASK-6']],
  ['admin', 'TaskSummary/properties/reason', ['VSA-ADM-TASK-1']],
  ['admin', 'Descriptor/properties/startable', ['VSA-ADM-DESC-1']],
  ['admin', 'Access/properties/scope', ['VSA-ADM-AUTH-5']],
  ['admin', 'Access/properties/delegation/anyOf/0/properties/acceptanceStatus', ['VSA-ADM-AUTH-5']],
  ['admin', 'Credential/properties/state', ['VSA-ADM-WAL-2']],
  ['admin', 'Credential/properties/presentation', ['VSA-ADM-WAL-2']],
  ['admin', 'IssuedCredential/properties/state', ['VSA-ADM-ISSUED-1']],
  ['admin', 'PresentationMadeItem/properties/outcome', ['VSA-ADM-PRES-1']],
  ['admin', 'PresentationReceived/properties/outcome', ['VSA-ADM-PRES-3']],
  ['admin', 'PresentationReceivedDetail/allOf/1/properties/checks/items/properties/check', ['VSA-ADM-PRES-4']],
  ['admin', 'PresentationReceivedDetail/allOf/1/properties/checks/items/properties/result', ['VSA-ADM-PRES-4']],
  ['admin', 'Author/properties/kind', ['VSA-ADM-REC-1']],
  ['admin', 'Import/properties/status', ['VSA-ADM-SET-10']],
  ['admin', 'Key/properties/type', ['VSA-ADM-SET-11']],
  ['admin', 'OnboardingOfferRole/properties/role', ['VSA-PUB-OBS-2']],
  ['admin', 'Document/properties/direction', ['VSA-ADM-DOC-1']],
  ['tenancy', 'Condition', ['VSA-TEN-OPS-1']],
  ['application', 'Channel/properties/state', ['VSA-APP-CHAN-1']],
  ['application', 'Channel/properties/verification/properties/result', ['VSA-APP-CHAN-1']],
  ['application', 'Invitation/properties/state', ['VSA-APP-INV-1']],
  ['application', 'BasicMessage/properties/role', ['VSA-APP-MOD-4']],
  ['application', 'SendReceiptsRequest/properties/receipts/items/properties/state', ['VSA-APP-MOD-3']],
  ['application', 'SendReactionsRequest/properties/reactions/items/properties/action', ['VSA-APP-MOD-3']],
  ['application', 'OfferCallRequest/properties/callType', ['VSA-APP-MOD-3']],
];
for (const [file, pointer, rules] of ENUMS) {
  const known = values(text(...rules));
  for (const v of enumOf(file, pointer)) if (!known.has(v)) fail(`enumerations: ${rules[0]} does not give the value ${v} of ${file} ${pointer}`);
}
// A table or a list of values: the two sets are equal.
const firstCells = (rule, pattern) => {
  const s = new Set();
  for (const line of text(rule).split('\n')) {
    if (!line.startsWith('| `')) continue;
    for (const m of line.split('|')[1].matchAll(/`([^`]+)`/g)) if (pattern.test(m[1])) s.add(m[1]);
  }
  return s;
};
const dotted = (rule, pattern) => new Set([...ticks(text(rule))].filter((v) => pattern.test(v)));
const same = (what, inSpec, inSchema) => {
  for (const v of inSchema) if (!inSpec.has(v)) fail(`tables: ${what}: the schema has ${v}, the specification does not`);
  for (const v of inSpec) if (!inSchema.has(v)) fail(`tables: ${what}: the specification has ${v}, the schema does not`);
};
const prefix = 'urn:verana:vsa:error:';
same('error codes of [VSA-ADM-CONV-4]', firstCells('VSA-ADM-CONV-4', /^[a-z-]+$/), new Set(enumOf('admin', 'Problem/properties/type').map((v) => v.replace(prefix, ''))));
same('error codes of [VSA-TEN-CONV-3]', new Set([...text('VSA-TEN-CONV-3').matchAll(/`([a-z-]+)` \(`[0-9]{3}`/g)].map((m) => m[1])),
  new Set(enumOf('tenancy', 'Problem/properties/type').map((v) => v.replace(prefix, ''))));
same('block reasons of [VSA-ADM-BLOCK-1]', firstCells('VSA-ADM-BLOCK-1', /^[A-Z_]+$/), new Set(enumOf('admin', 'Block/properties/reason')));
same('task kinds of [VSA-ADM-TASK-2]', firstCells('VSA-ADM-TASK-2', /^[A-Z_]+$/), new Set(enumOf('admin', 'TaskSummary/properties/kind')));
same('event types of [VSA-ADM-REC-3]', dotted('VSA-ADM-REC-3', /^[a-z]+\.[a-z-]+$/), new Set(listed('admin', 'Event/properties/type')));
same('fact types of [VSA-TEN-FACTS-1]', dotted('VSA-TEN-FACTS-1', /^(tenant|installation)\.[a-z-]+$/), new Set(listed('tenancy', 'Fact/properties/type')));
same('event types of [VSA-APP-EVT-1]', firstCells('VSA-APP-EVT-1', /^[a-z]+\.[a-z.-]+$/), new Set(listed('application', 'ApplicationEvent/properties/type')));

// ---------------------------------------------------------------- 4. the members
// The members of a definition are in the text of the rules that its description names first.
// A definition can take its members from more rules: this table names them.
const MORE = {
  Installation: ['VSA-TEN-INST-1'], Tenant: ['VSA-TEN-OPS-1'], Fact: ['VSA-TEN-FACTS-1'], Facts: ['VSA-TEN-FACTS-2'],
  FormerIdentifier: ['VSA-TEN-OPS-1'], NextIdentifier: ['VSA-TEN-OPS-1'], HostAnswer: ['VSA-TEN-OPS-11'],
  Problem: ['VSA-ADM-CONV-4', 'VSA-TEN-CONV-3'], Access: ['VSA-ADM-AUTH-5'], Session: ['VSA-ADM-AUTH-7'], Events: ['VSA-ADM-REC-4'],
  Event: ['VSA-ADM-REC-2'], Act: ['VSA-ADM-REC-1'], Author: ['VSA-ADM-REC-1'], Service: ['VSA-ADM-WAL-1'], Credential: ['VSA-ADM-WAL-2'],
  IssuedCredential: ['VSA-ADM-ISSUED-1'], PresentationMade: ['VSA-ADM-PRES-1'], PresentationMadeItem: ['VSA-ADM-PRES-1'],
  PresentationReceived: ['VSA-ADM-PRES-3'], PresentationEvidence: ['VSA-ADM-PRES-5'], Document: ['VSA-ADM-DOC-1'],
  Policy: ['VSA-ADM-SET-4', 'VSA-ADM-SET-1'], SignInSettings: ['VSA-ADM-SET-2', 'VSA-ADM-SET-1'], NotificationSettings: ['VSA-ADM-SET-7', 'VSA-ADM-SET-1'],
  Openid4vcSettings: ['VSA-ADM-SET-9', 'VSA-ADM-SET-1'], Import: ['VSA-ADM-SET-10'], Key: ['VSA-ADM-SET-11'], VsAccountSettings: ['VSA-ADM-SET-12'],
  ApplicationKey: ['VSA-ADM-SET-8'], ServiceEntry: ['VSA-ADM-SET-6'], OnboardingOfferRole: ['VSA-PUB-OBS-2'],
  OnboardingOfferDescriptor: ['VSA-PUB-OBS-2'], OnboardingOffer: ['VSA-PUB-OBS-2', 'VSA-ADM-SET-1'],
  FlowSummary: ['VSA-ADM-FLOW-1'], FlowData: ['VSA-ADM-FLOW-1'], Step: ['VSA-ADM-FLOW-1'], Link: ['VSA-ADM-FLOW-1'], Block: ['VSA-ADM-FLOW-1'],
  TimelineItem: ['VSA-ADM-FLOW-1'], OutcomeItem: ['VSA-ADM-FLOW-15'], TaskSummary: ['VSA-ADM-TASK-1'], Descriptor: ['VSA-ADM-DESC-1'],
  Challenge: ['VSA-ADM-AUTH-2'], Token: ['VSA-ADM-AUTH-3'], ChallengeRequest: ['VSA-ADM-AUTH-2'], TokenRequest: ['VSA-ADM-AUTH-3'],
  // The application interface adds the peer forms of [VSA-APP-FLOW-1] to the three calls that start a flow.
  RequestCredentialRequest: ['VSA-ADM-FLOW-7', 'VSA-APP-FLOW-1'], OfferCredentialRequest: ['VSA-ADM-FLOW-8', 'VSA-APP-FLOW-1'],
  RequestPresentationRequest: ['VSA-ADM-FLOW-9', 'VSA-APP-FLOW-1'],
  Offer: ['VSA-ADM-FLOW-8', 'VSA-ADM-TASK-6'], FlowCount: ['VSA-ADM-FLOW-5'], TaskCount: ['VSA-ADM-TASK-4'],
  Channel: ['VSA-APP-CHAN-1'], Invitation: ['VSA-APP-INV-1'], BasicMessage: ['VSA-APP-MOD-4'], CredentialDefinition: ['VSA-APP-AC-2'],
  CreateInvitationRequest: ['VSA-APP-INV-2'], ReferPeerRequest: ['VSA-APP-INV-4'], MessageSent: ['VSA-APP-MOD-3'],
  PrepareTenantRequest: ['VSA-TEN-OPS-2'], ActivateTenantRequest: ['VSA-TEN-OPS-5'], ExportTenantRequest: ['VSA-TEN-OPS-6'],
  ImportTenantRequest: ['VSA-TEN-OPS-14'], PrepareNextIdentifierRequest: ['VSA-TEN-OPS-12', 'VSA-TEN-OPS-2'],
};
// The members of a page of a list are those of [VSP-API-8], and the members of a problem are those of [VSP-ERR-1].
const ELSEWHERE = new Set(['items', 'nextCursor', 'type', 'status', 'title', 'detail']);
let checked = 0;
for (const [file, schema] of Object.entries(schemas)) {
  for (const [name, rules] of Object.entries(MORE)) {
    const def = schema.$defs[name];
    if (!def) continue;
    const known = names(text(...rules));
    // The members of the definition and of each object that it defines in place.
    const members = (node, found = []) => {
      if (!node || typeof node !== 'object' || node.$ref) return found;
      for (const [k, v] of Object.entries(node.properties ?? {})) { found.push(k); members(v, found); }
      for (const s of [...(node.allOf ?? []), ...(node.anyOf ?? []), ...(node.oneOf ?? [])]) members(s, found);
      if (node.items) members(node.items, found);
      if (node.then) members(node.then, found);
      return found;
    };
    for (const k of new Set(members(def))) {
      checked++;
      if (!known.has(k) && !(ELSEWHERE.has(k) && /Problem|List|Facts|Events/.test(name))) fail(`members: ${rules[0]} does not name the member ${k} of ${name} (${file})`);
    }
  }
}

if (problems.length) {
  for (const p of problems) console.log(p);
  console.log(`${problems.length} difference(s)`);
  process.exit(1);
}
console.log(`check: ${ops.length} calls, ${ENUMS.length} enumerations, 7 tables and ${checked} members agree with spec.md`);
