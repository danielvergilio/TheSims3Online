// One-time scoped migration, preserving pre-change copies for this unindexed tree.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'probe/InteractionDecisionSync.cs');
const backup = path.join(root, 'artifacts/InteractionDecisionSync-before-seeded.cs');
let source = fs.readFileSync(file, 'utf8');
if (!fs.existsSync(backup)) fs.writeFileSync(backup, source, 'utf8');
function replace(before, after) {
  if (source.split(before).length !== 2) throw new Error('Ambiguous/missing replacement: ' + before.slice(0, 90));
  source = source.replace(before, after);
}
function replaceRange(start, end, after) {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error('Missing range: ' + start);
  source = source.slice(0, a) + after + source.slice(b);
}
replace('        private const int InteractionRandomQueueLimit = 8192;\n', '');
replace('        private const int InteractionRandomWaitPumps = 300;\n', '');
replace('        private const string InteractionRandomVersion = "TS3RNG1";', '        private const string InteractionRandomVersion = "TS3RNG2-SplitMix64";');
replace('        private static int sInteractionDecisionPumps, sInteractionRandomBuffered;', '        private static int sInteractionDecisionPumps;\n        private static ulong sInteractionDecisionSessionSeed;');
replace('        private static readonly Dictionary<string, DecisionFrame> sDecisionFrames = new Dictionary<string, DecisionFrame>();\n', '');
replace('        private static readonly Queue<DecisionDraw> sDecisionOutgoing = new Queue<DecisionDraw>();\n', '');
replaceRange('        private sealed class DecisionStream\n', '        private sealed class InteractionRandomProvider', `        private sealed class DecisionStream
        {
            public ulong Sim, Id, Hash, Seed, Drawn;
            public string Descriptor;
        }
        private sealed class DecisionCancelledException : Exception
        { public DecisionCancelledException() : base("The replicated interaction is no longer active.") { } }
`);
replace('            sInteractionDecisionsStarted = true;\n            TryInstallInteractionRandomProvider();\n            Log("interaction decisions enabled owner-rng=True callsite-streams=True global-seed-unchanged=True late-phone-picker=True");', `            if (String.IsNullOrEmpty(sPlayerSessionName))
            { FailMultiplayerSession("RANDOM_SESSION", "A sessao compartilhada do RNG multiplayer nao foi inicializada."); return; }
            sInteractionDecisionSessionSeed = WireHash(InteractionRandomVersion + "|" + sPlayerSessionName);
            sInteractionDecisionsStarted = true;
            TryInstallInteractionRandomProvider();
            Log("interaction decisions enabled model=" + InteractionRandomVersion + " seeded-synchronous=True callsite-streams=True network-draw-tape=False global-seed-unchanged=True late-phone-picker=True");`);
replace('sDecisionStreams.Clear(); sDecisionFrames.Clear(); sDecisionOutgoing.Clear();', 'sDecisionStreams.Clear();');
replace('            sInteractionDecisionPumps = sInteractionRandomBuffered = 0;', '            sInteractionDecisionPumps = 0; sInteractionDecisionSessionSeed = 0;');
replaceRange('        private static string DecisionRootKey(', '        private static bool DecisionDoubleValid(', `        private static string DecisionRootKey(ulong sim, ulong id) { return sim + ":" + id; }
        private static string DecisionStreamKey(ulong sim, ulong id, ulong hash) { return sim + ":" + id + ":" + hash; }

        private static ulong MixInteractionDecision(ulong value)
        {
            unchecked
            {
                value = (value ^ (value >> 30)) * 0xbf58476d1ce4e5b9UL;
                value = (value ^ (value >> 27)) * 0x94d049bb133111ebUL;
                return value ^ (value >> 31);
            }
        }

        private static DecisionStream GetDecisionStream(DecisionMember member, string site)
        {
            string descriptor = member.Actor + "|" + member.Type + "|member=" + member.Ordinal + "|" + site;
            ulong hash = WireHash(descriptor); string key = DecisionStreamKey(member.Sim, member.Id, hash);
            DecisionStream stream;
            if (sDecisionStreams.TryGetValue(key, out stream))
            {
                if (stream.Descriptor != descriptor) throw new InvalidOperationException("interaction random stream hash collision");
                return stream;
            }
            if (sDecisionStreams.Count >= InteractionRandomStreamLimit) throw new InvalidOperationException("too many active interaction random streams");
            ulong rootSeed = MixInteractionDecision(sInteractionDecisionSessionSeed ^ WireHash(DecisionRootKey(member.Sim, member.Id)));
            stream = new DecisionStream { Sim = member.Sim, Id = member.Id, Hash = hash, Descriptor = descriptor,
                Seed = MixInteractionDecision(rootSeed ^ hash) };
            sDecisionStreams.Add(key, stream); return stream;
        }

`);
replaceRange('        private static unsafe double NextScopedInteractionRandom(', '        private static FieldInfo DecisionField(', `        private static double NextScopedInteractionRandom(IRandom original, Sim actor, InteractionInstance item, ulong sim, ulong id, string site)
        {
            try
            {
                WireAction action = FindWireAction(sim, id);
                if (!sInteractionDecisionsStarted || !sNetworkWorldReady || action == null || action.Terminal == 3 || action.Terminal == 4 || item.Cancelled)
                    throw new DecisionCancelledException();
                DecisionStream stream = GetDecisionStream(sDecisionMembers[item], site);
                // Both peers calculate the same stream. This hook is synchronous:
                // no packet/file access, native random provider, Sleep or polling.
                ulong sequence = checked(stream.Drawn + 1);
                ulong bits = MixInteractionDecision(unchecked(stream.Seed + 0x9e3779b97f4a7c15UL * sequence));
                stream.Drawn = sequence;
                return (bits >> 11) * (1.0 / 9007199254740992.0);
            }
            catch (DecisionCancelledException) { throw; }
            catch (Exception ex)
            {
                FailMultiplayerSession("INTERACTION_RANDOM", ex.GetType().Name + ": " + ex.Message);
                throw;
            }
        }

        private static void ReceiveInteractionDecisionFrame(uint kind, ulong sim, ulong id, ulong value)
        {
            if (!sInteractionDecisionsStarted || MultiplayerSessionFailed) return;
            // RNG2 sessions never publish RNG1 tape frames. Reject mixed versions
            // explicitly rather than ignoring bad packets or changing RNG state.
            if (kind >= InteractionRandomStream && kind <= InteractionRandomValue)
                FailMultiplayerSession("RNG_PROTOCOL_MISMATCH", "Foi recebido um pacote RNG antigo em uma sessao seeded-synchronous. Atualize todas as instancias juntas.");
        }

        private static bool HasPendingInteractionDecisions(ulong sim, ulong id) { return false; }

        private static void PollInteractionDecisionSync()
        {
            if (!sInteractionDecisionsStarted || MultiplayerSessionFailed) return;
            try
            {
                ++sInteractionDecisionPumps; TryInstallInteractionRandomProvider();
                foreach (SimDescription description in sPlayerSims.Values)
                    if (description != null && description.CreatedSim != null) ObserveInteractionCausalQueue(description.CreatedSim);
                if (sInteractionDecisionPumps % 60 == 0) CleanupClosedDecisionStreams();
            }
            catch (Exception ex) { FailMultiplayerSession("INTERACTION_DECISION_PUMP", ex.GetType().Name + ": " + ex.Message); }
        }

        private static void CleanupClosedDecisionStreams()
        {
            List<string> remove = new List<string>();
            foreach (KeyValuePair<string, DecisionStream> pair in sDecisionStreams)
            {
                WireAction action = FindWireAction(pair.Value.Sim, pair.Value.Id);
                if (action != null && action.Terminal >= 2 && action.Released) remove.Add(pair.Key);
            }
            foreach (string key in remove) sDecisionStreams.Remove(key);
        }

`);
fs.writeFileSync(file, source, 'utf8');
console.log('Migrated interaction RNG core to synchronous seeded streams; previous source preserved at ' + backup);
