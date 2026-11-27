const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const codecFile = path.join(root, 'probe/InteractionWireCodec.cs');
const source = fs.readFileSync(codecFile, 'utf8');
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function member(signature) {
  const start = source.indexOf(signature);
  if (start < 0) throw new Error('Production member missing: ' + signature);
  const brace = source.indexOf('{', start);
  let depth = 1;
  let end = brace + 1;
  while (depth && end < source.length) {
    if (source[end] === '{') ++depth;
    if (source[end] === '}') --depth;
    ++end;
  }
  if (depth) throw new Error('Unclosed production member: ' + signature);
  return source.slice(start, end);
}
const policy = [
  'private static string WireTypeId(',
  'private static bool WireAssemblyAllowed(',
  'private static bool WireClosedTypeAllowed(',
  'private static List<FieldInfo> WireGetFields(',
  'private static bool WireIsInteractionInfrastructure(',
  'private static bool WireInstanceDataField(',
  'private static bool WireFactoryStateType(',
  'private static bool WirePassiveType(',
  'private static bool WireListType(',
  'private static bool WireDictionaryType(',
].map(member).join('\n');
// Keep the production predicates intact while resolving typeof operands into
// the same reflection-only universe as the game metadata. The game's patched
// System/mscorlib cannot be substituted by the desktop CLR's live libraries.
const metadataTypeOf = text => text.replace(/typeof\(([^()]*)\)/g, 'InteractionCoverageTypeUniverse.Metadata(typeof($1))');
const generated = path.join(root, 'artifacts/InteractionCoverageSelection.cs');
fs.writeFileSync(generated, `using System;
using System.Collections;
using System.Collections.Generic;
using System.Reflection;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.Autonomy;
using Sims3.Gameplay.CAS;
using Sims3.Gameplay.Core;
using Sims3.Gameplay.Interactions;
using Sims3.Gameplay.Interfaces;
using Sims3.Gameplay.Socializing;
using Sims3.Gameplay.Utilities;
using Sims3.SimIFace;
internal static class InteractionCoverageSelection {
private const BindingFlags WireFields = BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;
${metadataTypeOf(policy)}
public static List<FieldInfo> Fields(Type type, bool instance) { return WireGetFields(type, instance); }
public static bool Data(FieldInfo field) { return WireInstanceDataField(field); }
public static bool Factory(Type type) { return WireFactoryStateType(type, 0); }
public static bool Infrastructure(Type type) { return WireIsInteractionInfrastructure(type); }
public static bool Passive(Type type) { return WirePassiveType(type); }
public static bool ClosedAllowed(Type type) { return WireClosedTypeAllowed(type, 0); }
public static bool List(Type type) { return WireListType(type); }
public static bool Dictionary(Type type) { return WireDictionaryType(type); }
}
internal static class InteractionCoverageTypeUniverse {
public static string References;
private static readonly Dictionary<Type, Type> Types = new Dictionary<Type, Type>();
public static Type Metadata(Type runtime) {
  // CLR unifies core types referenced by reflection-only game assemblies to
  // its own mscorlib. Loading the game's modified core Object is invalid here.
  if (runtime.Assembly == typeof(object).Assembly) return runtime;
  Type found;
  if (Types.TryGetValue(runtime, out found)) return found;
  string name = runtime.Assembly.GetName().Name;
  string file = System.IO.Path.Combine(References, name + ".dll");
  Assembly assembly = System.IO.File.Exists(file) ? Assembly.ReflectionOnlyLoadFrom(file) : Assembly.ReflectionOnlyLoad(runtime.Assembly.FullName);
  found = assembly.GetType(runtime.FullName, true);
  Types.Add(runtime, found); return found;
}
}
`, 'utf8');
const generatedHarness = path.join(root, 'artifacts/InteractionCoverageHarness-metadata.cs');
fs.writeFileSync(generatedHarness, metadataTypeOf(fs.readFileSync(path.join(root, 'tools/tests/InteractionCoverageHarness.cs'), 'utf8')), 'utf8');
const referencesDir = path.join(root, 'artifacts/references');
const references = ['SimIFace', 'ScriptCore', 'Sims3GameplaySystems', 'Sims3GameplayObjects', 'Sims3StoreObjects', 'Sims3Metadata', 'UI'];
const executable = path.join(root, 'artifacts/InteractionCoverage-audit.exe');
const build = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/target:exe', '/reference:System.Web.Extensions.dll', '/out:' + executable,
  ...references.map(name => '/reference:' + path.join(referencesDir, name + '.dll')),
  generated, generatedHarness,
], {cwd: root, encoding: 'utf8'});
if (build.stdout) process.stderr.write(build.stdout);
if (build.stderr) process.stderr.write(build.stderr);
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status || 1);
const run = spawnSync(executable, [referencesDir], {cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
if (run.stderr) process.stderr.write(run.stderr);
if (run.error) throw run.error;
if (run.status !== 0) process.exit(run.status || 1);
const result = JSON.parse(run.stdout);
result.codec = {
  sha256: digest(source), policySha256: digest(policy),
  valueCodecSha256: digest([
    'private static unsafe void WireWriteValue(', 'private static unsafe object WireReadValue(',
    'private static string WireWorldKey(', 'private static string WireCurrentWorldKey(',
    'private static WireWorldReference WireCaptureWorldReference(', 'private static void WireWriteWorldReference(',
    'private static WireWorldReference WireReadWorldReference(', 'private static void WireValidateWorldReference(',
    'private static IPhoneCell WireMatchPersonalPhone(', 'private static IPhoneCell WireFindPersonalPhone(',
    'private static WirePersonalPhoneReference WireCapturePersonalPhone(', 'private static void WireWritePersonalPhone(',
    'private static WirePersonalPhoneReference WireReadPersonalPhone(',
  ].map(member).join('\n')),
  wireVersion: source.match(/WireInteractionVersion\s*=\s*"([^"]+)"/)[1],
};
result.references = Object.fromEntries(references.map(name => [name, digest(fs.readFileSync(path.join(referencesDir, name + '.dll')))]));
const summary = {
  types: {instance: 0, definition: 0, concreteClosedInstance: 0, concreteClosedDefinition: 0, openGeneric: 0, abstract: 0},
  concreteClosedFields: {data: 0, factoryRuntime: 0, factoryDefinitionAlias: 0},
  dataStatus: {}, typeDataStatus: {}, categories: {}, families: {}, definitionAliasFields: [], nestedDefinitionFields: [], schemaErrors: [],
  rejectedDeclaredTypes: {},
};
const declarations = {data: new Set(), factoryRuntime: new Set(), factoryDefinitionAlias: new Set()};
for (const type of result.types) {
  ++summary.types[type.kind];
  if (type.abstract) ++summary.types.abstract;
  if (type.openGeneric) ++summary.types.openGeneric;
  if (type.abstract || type.openGeneric) continue;
  ++summary.types[type.kind === 'instance' ? 'concreteClosedInstance' : 'concreteClosedDefinition'];
  if (type.schemaError) summary.schemaErrors.push({type: type.name, error: type.schemaError});
  const family = summary.families[type.family] ??= {instanceTypes: 0, definitionTypes: 0, rejectedDataFields: 0, conditionalDataFields: 0, runtimeFields: 0, aliasFields: 0};
  ++family[type.kind + 'Types'];
  const statuses = new Set(type.fields.filter(field => field.selection === 'data').map(field => field.status));
  const typeStatus = statuses.has('rejected-when-populated') ? 'has-rejected-field-if-populated' : statuses.has('runtime-dependent') ? 'has-runtime-dependent-field' : 'declared-data-supported';
  const typeStatusKey = `${type.kind}:${typeStatus}`;
  summary.typeDataStatus[typeStatusKey] = (summary.typeDataStatus[typeStatusKey] || 0) + 1;
  for (const field of type.fields) {
    const declaration = field.owner + ':' + field.name;
    if (field.selection === 'factory-runtime') { ++summary.concreteClosedFields.factoryRuntime; ++family.runtimeFields; declarations.factoryRuntime.add(declaration); continue; }
    if (field.selection === 'factory-definition-alias') {
      ++summary.concreteClosedFields.factoryDefinitionAlias; ++family.aliasFields;
      declarations.factoryDefinitionAlias.add(declaration);
      summary.definitionAliasFields.push({type: type.name, owner: field.owner, field: field.name, declaredType: field.type});
      continue;
    }
    ++summary.concreteClosedFields.data;
    declarations.data.add(declaration);
    summary.dataStatus[field.status] = (summary.dataStatus[field.status] || 0) + 1;
    if (field.status === 'rejected-when-populated') ++family.rejectedDataFields;
    if (field.status === 'rejected-when-populated') {
      const entry = summary.rejectedDeclaredTypes[field.type] ??= {fields: 0, kinds: {}, examples: []};
      ++entry.fields; entry.kinds[type.kind] = (entry.kinds[type.kind] || 0) + 1;
      if (entry.examples.length < 3) entry.examples.push({type: type.name, field: field.name, issues: field.issues});
    }
    if (field.status === 'runtime-dependent') ++family.conditionalDataFields;
    for (const issue of field.issues) {
      const entry = summary.categories[issue.category] ??= {fields: 0, types: new Set(), declarations: new Set(), kinds: {}, examples: []};
      ++entry.fields; entry.types.add(type.name);
      entry.declarations.add(declaration);
      entry.kinds[type.kind] = (entry.kinds[type.kind] || 0) + 1;
      if (entry.examples.length < 12) entry.examples.push({type: type.name, kind: type.kind, field: field.name, declaredType: field.type, path: issue.path});
      if (issue.category === 'nested-definition-reference') summary.nestedDefinitionFields.push({type: type.name, kind: type.kind, owner: field.owner, field: field.name, declaredType: field.type, path: issue.path});
    }
  }
}
for (const entry of Object.values(summary.categories)) { entry.types = entry.types.size; entry.declarations = entry.declarations.size; }
summary.uniqueFieldDeclarations = Object.fromEntries(Object.entries(declarations).map(([key, value]) => [key, value.size]));
result.summary = summary;
result.semanticReferences = {
  wireVersion: result.codec.wireVersion,
  lot: 'World enum + world filename basename + persistent LotId; exact LotManager.GetLot lookup, exact type and lot identity validation.',
  worldlot: 'Same world identity + explicit LotManager.GetWorldLot lookup + exact persisted lot/type validation.',
  terrain: 'Same world identity + local Terrain.Singleton + exact type validation.',
  playerSim: 'Logical registered player network identity + exact concrete type validation.',
  personalPhone: 'Registered player Sim owner + exact concrete IPhoneCell type + exactly one matching owned inventory phone. No new phone is created; ambiguity, wrong owner and type mismatch reject.',
  otherGameObject: 'Existing network/native ObjectGuid mapping + exact concrete type validation. The current codec does not infer a correspondence for independently created objects.',
  forbiddenFallbacks: ['No nearest object lookup.', 'No lot selection from coordinates.', 'No creation of substitute NPCs or objects.', 'No replacement with an arbitrary object of the same type.'],
  regressionEvidence: {
    action: 'artifacts/player-sessions/1793411786638-3d914943-dee0-41eb-9d3b-a526f3409bc6/actions/6076256740943331329-5046.wire',
    interaction: 'Sims3.Gameplay.Core.VisitCommunityLot', previousProxyObjectGuid: '34372607330585115',
    finding: 'TS3IW2 transmitted the Lot proxy ObjectId as a generic game reference and the peer had no native object for that local proxy ID. VisitCommunityLot is Interaction<Sim,Lot>.',
    source: [
      {file: 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', lines: '1016146-1016151', finding: 'VisitCommunityLot is typed with Lot as its target.'},
      {file: 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', lines: '990692-990700', finding: 'Lot.LotId reads the persistent mLotId field.'},
      {file: 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', lines: '2172399-2172418', finding: 'LotManager.GetLot resolves sLots with an exact ulong key.'},
    ],
  },
  personalPhoneRegressionEvidence: {
    action: 'artifacts/player-sessions/1793411786638-3d914943-dee0-41eb-9d3b-a526f3409bc6/actions/6076256740943331329-5053.wire',
    interaction: 'Sims3.Gameplay.Objects.Electronics.Phone.CallChat', previousObjectGuid: '17026703867945481952',
    source: [
      {file: 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', lines: '74249-74258', finding: 'Sim.CellPhoneInteractionProxy obtains IPhoneCell from the owning Sim inventory before exposing its self interactions.'},
      {file: 'artifacts/cli-arguments/managed-Sims3GameplayObjects.il', lines: '527983-528003', finding: 'PhoneCell.Owner resolves ItemComp.InventoryParent.Owner.'},
    ],
    laterChoiceBoundary: 'The captured 5053 Definition.Receiver is null. Selecting the call recipient after enqueue requires a separate authoritative picker/result contract; resolving the personal phone does not validate this later choice.',
  },
  validation: 'Standalone harness validates production encoding/decoding and identity checks on real extracted Lot/WorldLot/Terrain types without a running simulator. Full remote execution still requires the coordinated updated pair.',
};
result.followupPlan = [
  {
    status: 'implemented-in-instance-field-policy',
    strategy: 'Keep local outfit and sound execution resources; transfer their input fields separately.',
    affectedFieldOccurrences: {switchOutfitHelper: 207, objectSound: 176},
    evidence: [
      {file: 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', lines: '56134-56151', finding: 'BeExtinguished constructs SwitchOutfitHelper from its local Actor and outfit inputs, then starts it.'},
      {file: 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', lines: '22157-22173', finding: 'A local state machine event constructs ObjectSound using local target ObjectGuid and sound name, then starts the sound.'},
      {file: 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', lines: '1159905-1159937', finding: 'AttendClass creates its local mClassSound and mClassSound2 in the execution path.'},
    ],
    limitation: 'This is structural preservation of execution resources. It does not establish complete replicated execution or prove every excluded resource field has no externally assigned input.',
  },
  {
    status: 'deferred-pending-semantic-identity-contract',
    strategy: 'Encode nested definitions as typed data graphs with complete fingerprints and aliases, and encode InteractionObjectPair/InteractionInstanceParameters semantically rather than cloning tuning/executors.',
    affectedFieldOccurrences: {nestedDefinitionData: summary.categories['nested-definition-reference']?.fields || 0, directDefinitionInstanceAliases: summary.concreteClosedFields.factoryDefinitionAlias},
    examples: ['FishWithSelectedBait.instParams', 'Homework.GetHomework.Definition.IntDef', 'Sim.Join.Definition.InteractionToJoinIOP', 'ScienceLab.SellSamplesChoose.mInstParams'],
    safeguards: ['Preserve graph identity and cycles.', 'Resolve target objects and actors by network identity.', 'Do not copy IOP tuning, ScoringFunction delegates or runtime type caches.', 'Do not assume every Definition field refers to the primary definition.'],
    evidence: [
      {file: 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', lines: '2354589-2354602', finding: 'TeachToWalk builds a distinct SocialInteractionB.NoAgeCheckDefinition for mSocialToPushToTarget during Run.'},
      {file: 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', lines: '402023-402035', finding: 'DoCarpoolPickupAndDropoff constructs a distinct GetInCarpool.Definition with passengers and context.'},
      {file: 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', lines: '858045-858050', finding: 'ReactToSkinnyDipper receives a separate SkinnyDipInteraction definition as a parameter.'},
    ],
  },
  {
    status: 'deferred-pending-local-binding-proof',
    strategy: 'Treat immutable catalog objects and owner components as semantic references: Recipe by installed catalog key, Skill by owning Sim and skill identity, and similar components by stable owner.',
    examples: {recipeFieldOccurrences: summary.rejectedDeclaredTypes['Sims3.Gameplay.Objects.FoodObjects.Recipe']?.fields || 0, recipeBarrier: 'Ingredient callback and cooking step type metadata are currently copied as nested fields.', skillBarrier: 'SkillLevelUpEvent and lifetime opportunity callbacks belong to the local Sim component.'},
    safeguards: ['Retain every selected recipe/skill/input key.', 'Require exact local resolution before enqueue.', 'Reject unresolved references explicitly instead of constructing duplicate owner state.'],
  },
  {
    status: 'deferred-pending-local-candidate-contract',
    strategy: 'For a nonnull Definition callback, fingerprint its symbolic identity only when an installed local candidate supplies the same callback; preserve the locally supplied delegate.',
    affectedDefinitionFieldOccurrences: summary.categories['executable-callback']?.kinds.definition || 0,
    safeguards: ['Do not transmit or instantiate arbitrary executable code.', 'Do not omit callbacks from the fingerprint.', 'Do not clone a callback target or bind a delegate solely from sender-provided method names.', 'If no equivalent local callback exists, report unresolved compatibility rather than execute a partial definition.'],
  },
];
const artifact = path.join(root, 'artifacts/interaction-coverage-audit.json');
const schema = {
  codecPolicy: result.codec.policySha256, valueCodec: result.codec.valueCodecSha256, references: result.references,
  types: result.types.map(type => ({name: type.name, kind: type.kind, abstract: type.abstract, openGeneric: type.openGeneric, schemaError: type.schemaError,
    fields: type.fields.map(field => ({owner: field.owner, name: field.name, type: field.type, selection: field.selection, selected: field.selectedByProductionSchema, status: field.status, issues: field.issues}))})),
};
result.schemaSha256 = digest(JSON.stringify(schema));
if (process.argv.includes('--check') && fs.existsSync(artifact)) {
  const previous = JSON.parse(fs.readFileSync(artifact, 'utf8'));
  if (previous.schemaSha256 !== result.schemaSha256) throw new Error('Interaction schema/policy drift: previous=' + previous.schemaSha256 + ' current=' + result.schemaSha256);
}
fs.writeFileSync(artifact, JSON.stringify(result, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({artifact, schemaSha256: result.schemaSha256, assemblies: result.assemblies, metadataErrors: result.metadataErrors.length,
  types: summary.types, concreteClosedFields: summary.concreteClosedFields, dataStatus: summary.dataStatus,
  categories: Object.fromEntries(Object.entries(summary.categories).map(([key, value]) => [key, {fields: value.fields, types: value.types}])),
  schemaErrors: summary.schemaErrors.length, schemaErrorExamples: summary.schemaErrors.slice(0, 3)}, null, 2));
if (process.argv.includes('--details')) console.log(JSON.stringify({
  uniqueFieldDeclarations: summary.uniqueFieldDeclarations, typeDataStatus: summary.typeDataStatus,
  definitionAliasFields: summary.definitionAliasFields, nestedDefinitionFields: summary.nestedDefinitionFields,
  categories: summary.categories,
  familiesWithMostBlockedData: Object.entries(summary.families).sort((a, b) => b[1].rejectedDataFields - a[1].rejectedDataFields).slice(0, 15),
}, null, 2));
if (process.argv.includes('--gaps')) console.log(JSON.stringify({
  rejectedDeclaredTypes: Object.entries(summary.rejectedDeclaredTypes).sort((a, b) => b[1].fields - a[1].fields).slice(0, 25),
}, null, 2));
