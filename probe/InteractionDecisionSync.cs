using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Reflection;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.CAS;
using Sims3.Gameplay.Interactions;
using Sims3.SimIFace;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private const uint InteractionRandomStream = 0xffffffa9;
        private const uint InteractionRandomIndex = 0xffffffaa;
        private const uint InteractionRandomValue = 0xffffffab;
        private const int InteractionRandomStreamLimit = 4096;
        private const string InteractionRandomVersion = "TS3RNG2-SplitMix64";
        private static bool sInteractionDecisionsStarted;
        private static int sInteractionDecisionPumps;
        private static ulong sInteractionDecisionSessionSeed;
        private static bool sDecisionMissingOffsetReported, sDecisionMissingStackReported, sDecisionLocalRoutingReported;
        private static bool sDecisionBeachUmbrellaReported, sDecisionBeachStereoReported;
        private static bool sDecisionLocalIdleReported;
        private static FieldInfo sInteractionRandomProviderField;
        private static InteractionRandomProvider sInteractionRandomProvider;
        private static readonly Dictionary<InteractionInstance, DecisionMember> sDecisionMembers = new Dictionary<InteractionInstance, DecisionMember>();
        private static readonly Dictionary<string, int> sDecisionOrdinals = new Dictionary<string, int>();
        private static readonly Dictionary<string, DecisionStream> sDecisionStreams = new Dictionary<string, DecisionStream>();
        private static readonly Dictionary<ulong, bool> sDecisionDeferred = new Dictionary<ulong, bool>();
        private static readonly Dictionary<Sim, List<InteractionInstance>> sDecisionQueues = new Dictionary<Sim, List<InteractionInstance>>();
        private static readonly Dictionary<ulong, int> sDecisionSuppressedTasks = new Dictionary<ulong, int>();

        private sealed class DecisionMember
        {
            public InteractionInstance Interaction;
            public ulong Sim, Id, Actor;
            public int Ordinal;
            public string Type;
        }
        private sealed class DecisionStream
        {
            public ulong Sim, Id, Hash, Seed, Drawn;
            public string Descriptor;
        }
        private sealed class DecisionCancelledException : Exception
        { public DecisionCancelledException() : base("The replicated interaction is no longer active.") { } }
        private sealed class InteractionRandomProvider : IRandom
        {
            public readonly IRandom Original;
            public InteractionRandomProvider(IRandom original) { Original = original; }
            public double NextDouble() { return NextInteractionRandom(Original); }
        }
        private sealed class InteractionRandomSuppression : IDisposable
        {
            private readonly ulong mTask;
            private bool mDisposed;
            public InteractionRandomSuppression(ulong task) { mTask = task; }
            public void Dispose()
            {
                if (mDisposed) return; mDisposed = true;
                int count;
                if (!sDecisionSuppressedTasks.TryGetValue(mTask, out count)) return;
                if (count <= 1) sDecisionSuppressedTasks.Remove(mTask); else sDecisionSuppressedTasks[mTask] = count - 1;
            }
        }

        // Suppression belongs to a simulator task, not to the process. A helper
        // may yield without leaking its suppression into another Sim's action.
        private static IDisposable SuppressInteractionRandomForCurrentTask()
        {
            ulong task = Simulator.CurrentTask.Value; int count;
            sDecisionSuppressedTasks.TryGetValue(task, out count); sDecisionSuppressedTasks[task] = count + 1;
            return new InteractionRandomSuppression(task);
        }

        private static void StartInteractionDecisionSync()
        {
            StopInteractionDecisionSync();
            if (!PlayerModeEnabled || MultiplayerSessionFailed) return;
            if (String.IsNullOrEmpty(sPlayerSessionName))
            { FailMultiplayerSession("RANDOM_SESSION", "A sessao compartilhada do RNG multiplayer nao foi inicializada."); return; }
            object hookReady = AppDomain.CurrentDomain.GetData("TS3MP.InteractionExecutionHook.v2");
            if (!(hookReady is bool) || !(bool)hookReady)
            { FailMultiplayerSession("INTERACTION_HOOK", "O interceptador global de interacoes nao foi instalado pelo S3MM."); return; }
            sInteractionDecisionSessionSeed = WireHash(InteractionRandomVersion + "|" + sPlayerSessionName);
            sInteractionDecisionsStarted = true;
            InstallInteractionExecutionGate();
            TryInstallInteractionRandomProvider();
            Log("interaction decisions enabled model=" + InteractionRandomVersion + " seeded-synchronous=True callsite-streams=True network-draw-tape=False global-seed-unchanged=True late-phone-picker=True");
        }

        private static void StopInteractionDecisionSync()
        {
            sInteractionDecisionsStarted = false;
            RemoveInteractionExecutionGate();
            if (sInteractionRandomProvider != null && sInteractionRandomProviderField != null)
            {
                try
                {
                    if (Object.ReferenceEquals(sInteractionRandomProviderField.GetValue(null), sInteractionRandomProvider))
                        sInteractionRandomProviderField.SetValue(null, sInteractionRandomProvider.Original);
                }
                catch (Exception ex) { Log("interaction random provider restore error=" + ex.GetType().Name + " " + ex.Message); }
            }
            sInteractionRandomProvider = null; sInteractionRandomProviderField = null;
            sDecisionMembers.Clear(); sDecisionOrdinals.Clear(); sDecisionStreams.Clear(); sDecisionDeferred.Clear(); sDecisionQueues.Clear(); sDecisionSuppressedTasks.Clear();
            sInteractionDecisionPumps = 0; sInteractionDecisionSessionSeed = 0;
            sDecisionMissingOffsetReported = sDecisionMissingStackReported = sDecisionLocalRoutingReported = false;
            sDecisionBeachUmbrellaReported = sDecisionBeachStereoReported = false;
            sDecisionLocalIdleReported = false;
        }

        private static void TryInstallInteractionRandomProvider()
        {
            if (!sInteractionDecisionsStarted || MultiplayerSessionFailed) return;
            if (sInteractionRandomProviderField == null)
                sInteractionRandomProviderField = typeof(RandomGen).GetField("gRandomGen", BindingFlags.Static | BindingFlags.NonPublic);
            if (sInteractionRandomProviderField == null) throw new MissingFieldException(typeof(RandomGen).FullName, "gRandomGen");
            object installed = sInteractionRandomProviderField.GetValue(null);
            if (sInteractionRandomProvider != null)
            {
                if (!Object.ReferenceEquals(installed, sInteractionRandomProvider))
                    FailMultiplayerSession("RANDOM_PROVIDER_REPLACED", "Outro componente substituiu a fonte aleatoria durante a sessao multiplayer.");
                return;
            }
            IRandom original = installed as IRandom;
            if (original == null) original = AppDomain.CurrentDomain.GetData("RandomGen") as IRandom;
            if (original == null) return; // The engine can still be installing its services.
            if (original is InteractionRandomProvider) throw new InvalidOperationException("stale multiplayer random provider");
            sInteractionRandomProvider = new InteractionRandomProvider(original);
            sInteractionRandomProviderField.SetValue(null, sInteractionRandomProvider);
            Log("interaction random provider installed scoped-by-simulator-task=True");
        }

        private static void RegisterInteractionDecisionMember(InteractionInstance item, ulong sim, ulong id)
        {
            if (!sInteractionDecisionsStarted || item == null || item.InstanceActor == null || item.InstanceActor.SimDescription == null || sDecisionMembers.ContainsKey(item)) return;
            ulong actor = NetworkSimId(item.InstanceActor.SimDescription);
            if (actor <= PlayerNetworkBase || actor > PlayerNetworkBase + 8) return;
            string type = WireTypeId(item.GetType()), key = sim + ":" + id + ":" + actor + ":" + type;
            int ordinal; sDecisionOrdinals.TryGetValue(key, out ordinal); ++ordinal;
            if (ordinal > 65536 || sDecisionMembers.Count >= 65536) throw new InvalidOperationException("interaction decision member history exceeds session limit");
            sDecisionOrdinals[key] = ordinal;
            sDecisionMembers.Add(item, new DecisionMember { Interaction = item, Sim = sim, Id = id, Actor = actor, Type = type, Ordinal = ordinal });
            Log("interaction trace member sim=" + sim + " id=" + id + " actor=" + actor + " ordinal=" + ordinal + " type=" + type);
        }

        private static bool TryResolveCurrentCausalAction(out Sim actor, out InteractionInstance item, out ulong sim, out ulong id)
        { return TryResolveDecisionExecution(false, out actor, out item, out sim, out id); }

        private static bool TryResolveDecisionExecution(bool includeTerminal, out Sim actor, out InteractionInstance item, out ulong sim, out ulong id)
        {
            actor = null; item = null; sim = id = 0;
            if (!sInteractionDecisionsStarted || !PlayerModeEnabled || MultiplayerSessionFailed) return false;
            ObjectGuid task = Simulator.CurrentTask;
            if (task == ObjectGuid.InvalidObjectGuid) return false;
            foreach (SimDescription description in sPlayerSims.Values)
            {
                Sim current = description == null ? null : description.CreatedSim;
                if (current == null || current.ObjectId != task) continue;
                InteractionInstance running = current.CurrentInteraction;
                if (running == null) return false;
                WireAction action = MatchWireMember(current, running);
                if (action == null || (!includeTerminal && action.Terminal >= 2)) return false;
                actor = current; item = running; sim = action.Sim; id = action.Id;
                RegisterInteractionDecisionMember(item, sim, id);
                return true;
            }
            return false;
        }

        // QueueChanged is synchronous. A different Sim's actor task creating a
        // new queue member proves causality even when EA omitted GroupId/link.
        // Polling from our pump cannot establish this relation and never does.
        private static void ObserveInteractionCausalQueue(Sim receivingActor)
        {
            if (!sInteractionDecisionsStarted || receivingActor == null) return;
            List<InteractionInstance> snapshot = SnapshotWireQueue(receivingActor), previous;
            bool known = sDecisionQueues.TryGetValue(receivingActor, out previous);
            sDecisionQueues[receivingActor] = snapshot;
            Sim creator; InteractionInstance parent; ulong sim, id;
            if (!known || !TryResolveCurrentCausalAction(out creator, out parent, out sim, out id)) return;
            foreach (InteractionInstance candidate in snapshot)
            {
                if (previous.Contains(candidate) || candidate == parent || candidate.InstanceActor != receivingActor || MatchWireMember(receivingActor, candidate) != null) continue;
                AttachWireCallbacks(candidate, sim, id);
                RegisterInteractionDecisionMember(candidate, sim, id);
                Log("interaction trace causal-child sim=" + sim + " id=" + id + " creator=" + NetworkSimId(creator.SimDescription) + " actor=" + NetworkSimId(receivingActor.SimDescription) + " local=" + candidate.Id + " proof=simulator-task-queue-callback");
            }
        }

        private static bool IsTransparentDecisionFrame(Type type, string method)
        {
            string name = type.FullName;
            if (name == typeof(Bootstrap).FullName && (method == "DecisionCallSite" || method == "NextInteractionRandom")) return true;
            if (name == typeof(InteractionRandomProvider).FullName && method == "NextDouble") return true;
            return name != null && name == typeof(Bootstrap).FullName + "+WireCallbackPair" &&
                (method == "CallbackOnStart" || method == "CallbackOnCompletion" || method == "CallbackOnFailure");
        }

        private static bool IsLocalRoutingDecisionFrame(Type type, string method)
        {
            if (type == null) return false;
            // Planning, station selection and route animation depend on the local
            // path graph. They are not choices of the replicated interaction.
            // Include inherited/nested implementations, not arbitrary types with
            // "Route" in their names (an interaction can have gameplay outcomes).
            for (Type current = type; current != null; current = current.BaseType)
            {
                string name = current.FullName;
                if (name == null) continue;
                if (name == "Sims3.Gameplay.ObjectComponents.RoutingComponent" ||
                    name == "Sims3.Gameplay.Actors.SimRoutingComponent" ||
                    name.StartsWith("Sims3.Gameplay.ObjectComponents.RoutingComponent+") ||
                    name.StartsWith("Sims3.Gameplay.Actors.SimRoutingComponent+") ||
                    name.StartsWith("Sims3.Gameplay.Routing.") ||
                    name == "Sims3.SimIFace.Route" || name.StartsWith("Sims3.SimIFace.Route+")) return true;
            }
            // Sim exposes wrappers which can remain on the stack even when the
            // VM omits the component frame. These EA methods delegate routing.
            return typeof(Sim).IsAssignableFrom(type) && method != null &&
                (method.StartsWith("RouteTo") || method.StartsWith("DoRoute") || method.StartsWith("CreateRoute") ||
                 method.StartsWith("CanRouteTo") || method == "RouteAway" || method.StartsWith("RouteTurnToFace") ||
                 method == "RouteFailure" || method == "PlayRouteFailure" || method == "PlayRouteFailThoughtBalloon" ||
                 method == "CheckPlayRouteFailFrequency" || method == "CheckAndUpdatePlayRouteFailFrequency");
        }

        private static bool IsLocalIdleDecisionFrame(Type type, string method)
        {
            // These EA methods only choose animation/Jazz loops, facial overlays
            // and thought balloons. Loop cadence legitimately varies per client.
            // Do not exclude other posture or IdleManager gameplay operations.
            return type != null && type.FullName == "Sims3.Gameplay.ActorSystems.IdleManager" &&
                (method == "ChoosePostureIdle" || method == "ChooseIdleFromType");
        }

        private static string DecisionCallSite()
        {
            StackTrace trace;
            try { trace = new StackTrace(false); }
            catch { return DecisionMissingStackSite(); }
            string chosen = null, path = String.Empty;
            bool lacksOffset = false;
            int frameCount;
            try { frameCount = trace.FrameCount; }
            catch { return DecisionMissingStackSite(); }
            for (int index = 0; index < frameCount && index < 96; ++index)
            {
                StackFrame frame; MethodBase method;
                try { frame = trace.GetFrame(index); method = frame == null ? null : frame.GetMethod(); }
                catch { continue; }
                Type type = method == null ? null : method.DeclaringType;
                if (type == null) continue;
                if (IsLocalIdleDecisionFrame(type, method.Name))
                {
                    if (!sDecisionLocalIdleReported)
                    {
                        sDecisionLocalIdleReported = true;
                        Log("interaction random partition idle-animation-selection=local type=" + type.FullName + " method=" + method.Name);
                    }
                    return null;
                }
                if (IsLocalRoutingDecisionFrame(type, method.Name))
                {
                    if (!sDecisionLocalRoutingReported)
                    {
                        sDecisionLocalRoutingReported = true;
                        Log("interaction random partition route-planning=local type=" + type.FullName + " method=" + method.Name);
                    }
                    // Explicit domain exclusion before creating any stream. A
                    // missing gameplay draw still never falls back to this path.
                    return null;
                }
                if (type.Assembly == typeof(Bootstrap).Assembly)
                {
                    if (IsTransparentDecisionFrame(type, method.Name)) continue;
                    // Travel/inventory/serialization invoked by the mod can run
                    // inside a Sim task; their random work is not a game branch.
                    return null;
                }
                if (type == typeof(RandomGen) || type.FullName == "Sims3.Gameplay.Core.RandomUtil") continue;
                string assembly = type.Assembly.GetName().Name;
                if (assembly != "Sims3GameplaySystems" && assembly != "Sims3GameplayObjects" && assembly != "Sims3StoreObjects") continue;
                if (chosen == null)
                {
                    int offset;
                    try { offset = frame.GetILOffset(); }
                    catch { offset = -1; }
                    lacksOffset = offset < 0;
                    chosen = WireTypeId(type) + "|" + method.ToString() + (lacksOffset ? "|IL=unavailable" : "|IL=" + offset.ToString(CultureInfo.InvariantCulture));
                }
                path += "|caller=" + WireTypeId(type) + "." + method.ToString();
                // A gameplay helper or an Interaction callback can appear above
                // routing. Inspect the whole action stack up to the actor loop.
                if (typeof(Sim).IsAssignableFrom(type) && method.Name == "DoInteraction") break;
            }
            if (chosen == null) return DecisionMissingStackSite();
            if (!lacksOffset) return chosen;
            if (!sDecisionMissingOffsetReported) { sDecisionMissingOffsetReported = true; Log("interaction random capability il-offset=unavailable fallback=method-callstack-sequence"); }
            return chosen + path;
        }

        private static string DecisionMissingStackSite()
        {
            if (!sDecisionMissingStackReported) { sDecisionMissingStackReported = true; Log("interaction random capability callstack=unavailable fallback=member-sequence"); }
            return "managed-stack-unavailable|member-sequence";
        }

        private static string DecisionRootKey(ulong sim, ulong id) { return sim + ":" + id; }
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

        private static bool DecisionDoubleValid(double value) { return !Double.IsNaN(value) && !Double.IsInfinity(value) && value >= 0.0 && value < 1.0; }

        private static bool TryAdaptReplicaSelectableBranch(Sim actor, InteractionInstance item, ulong sim, ulong id, string site, out double value)
        {
            value = 0.0;
            if (!PlayerModeEnabled || actor == null || actor.SimDescription == null || item == null || item.Autonomous ||
                NetworkSimId(actor.SimDescription) != sim || actor.IsSelectable ||
                item.GetType().FullName != "Sims3.Gameplay.Objects.Island.BeachTowelPosture+EnterBeachTowel") return false;
            SimDescription owner = FindNetworkSim(sim);
            if (owner == null || IsLocalPlayerSim(owner)) return false;
            string prefix = WireTypeId(item.GetType()) + "|Boolean ";
            string field, method;
            bool umbrella;
            if (site.StartsWith(prefix + "ShouldPutUpUmbrella()|"))
            { umbrella = true; method = "ShouldPutUpUmbrella"; field = "kChanceNPCPutUpUmbrella"; }
            else if (site.StartsWith(prefix + "ShouldTurnOnStereo()|"))
            { umbrella = false; method = "ShouldTurnOnStereo"; field = "kChanceNPCTurningOnRadio"; }
            else return false;
            // EA selectable + manual returns false before drawing. The replay's
            // nonselectable actor reaches the NPC RandomChance instead. Encode
            // that proven false branch, rather than inventing an owner RNG draw.
            // IsVampire returns true before this RNG call and is never intercepted.
            Type towel = typeof(Sim).Assembly.GetType("Sims3.Gameplay.Objects.Island.BeachTowel", true);
            FieldInfo tuning = towel.GetField(field, BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic);
            if (tuning == null || tuning.FieldType != typeof(float)) throw new InvalidOperationException("selectable-branch adapter tuning is unavailable: " + field);
            float chance = (float)tuning.GetValue(null);
            if (Single.IsNaN(chance) || Single.IsInfinity(chance) || chance < 0f || chance > 100f)
                throw new InvalidOperationException("selectable-branch adapter requires NPC chance in [0,100]: " + field);
            value = 0.9999999999999999; // Valid IRandom double; EA conv.r4 rounds to 1f.
            float percent = (float)value * 100f;
            if (percent != 100f || percent < chance) throw new InvalidOperationException("selectable-branch adapter cannot encode the proven false outcome");
            if (umbrella ? !sDecisionBeachUmbrellaReported : !sDecisionBeachStereoReported)
            {
                if (umbrella) sDecisionBeachUmbrellaReported = true; else sDecisionBeachStereoReported = true;
                Log("interaction selectable branch adapted sim=" + sim + " id=" + id + " method=" + method + " manual-owner-outcome=False npcChance=" + chance + " authoritative-rng-draw=False");
            }
            return true;
        }

        private static unsafe double NextInteractionRandom(IRandom original)
        {
            if (sDecisionSuppressedTasks.ContainsKey(Simulator.CurrentTask.Value)) return original.NextDouble();
            Sim actor; InteractionInstance item; ulong sim, id;
            if (!TryResolveDecisionExecution(true, out actor, out item, out sim, out id)) return original.NextDouble();
            string site;
            try { site = DecisionCallSite(); }
            catch (Exception ex) { FailMultiplayerSession("INTERACTION_RANDOM_SITE", ex.GetType().Name + ": " + ex.Message); throw; }
            if (site == null) return original.NextDouble();
            double adapted;
            try { if (TryAdaptReplicaSelectableBranch(actor, item, sim, id, site, out adapted)) return adapted; }
            catch (Exception ex) { FailMultiplayerSession("INTERACTION_SELECTABLE_BRANCH", ex.GetType().Name + ": " + ex.Message); throw; }
            return NextScopedInteractionRandom(original, actor, item, sim, id, site);
        }

        private static double NextScopedInteractionRandom(IRandom original, Sim actor, InteractionInstance item, ulong sim, ulong id, string site)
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

        private static FieldInfo DecisionField(Type type, string name)
        {
            for (Type current = type; current != null; current = current.BaseType)
            {
                FieldInfo field = current.GetField(name, BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly);
                if (field != null) return field;
            }
            return null;
        }

        private static object SelectedLatePhoneReceiver(InteractionInstance item)
        {
            FieldInfo selected = DecisionField(item.GetType(), "mSimToCall");
            object value = selected == null ? null : selected.GetValue(item);
            if (value == null)
            { FieldInfo description = DecisionField(item.GetType(), "mDescription"); if (description != null) value = description.GetValue(item); }
            return value;
        }

        private static bool IsValidatedLatePhoneCall(InteractionInstance item)
        { return item != null && item.GetType().FullName == "Sims3.Gameplay.Objects.Electronics.Phone+CallChat"; }

        private static bool ShouldDeferWireCommandCapture(InteractionInstance item)
        {
            if (!IsValidatedLatePhoneCall(item) || item.InteractionDefinition == null) return false;
            FieldInfo receiver = DecisionField(item.InteractionDefinition.GetType(), "Receiver");
            if (receiver == null) throw new MissingFieldException(item.InteractionDefinition.GetType().FullName, "Receiver");
            if (receiver.GetValue(item.InteractionDefinition) != null || SelectedLatePhoneReceiver(item) != null)
            {
                if (sDecisionDeferred.Remove(item.Id)) Log("interaction late decision resolved id=" + item.Id + " kind=phone-chat-receiver");
                return false;
            }
            if (!sDecisionDeferred.ContainsKey(item.Id))
            { sDecisionDeferred.Add(item.Id, true); Log("interaction late decision awaiting id=" + item.Id + " kind=phone-chat-receiver"); }
            return true;
        }

        private static InteractionDefinition ResolveWireDecisionDefinition(InteractionInstance item)
        {
            InteractionDefinition definition = item.InteractionDefinition;
            if (!IsValidatedLatePhoneCall(item)) return definition;
            FieldInfo receiver = DecisionField(definition.GetType(), "Receiver");
            if (receiver == null) throw new MissingFieldException(definition.GetType().FullName, "Receiver");
            if (receiver.GetValue(definition) != null) return definition;
            object selected = SelectedLatePhoneReceiver(item);
            if (selected == null) throw new InvalidOperationException("phone chat command was serialized before its receiver decision");
            // The menu singleton remains untouched. The wire definition alone
            // receives the owner's picker result, which bypasses the peer picker.
            InteractionDefinition copy = WireRestoreDefinition(WireTypeId(definition.GetType()), WireDefinitionFingerprint(definition));
            receiver.SetValue(copy, selected);
            return copy;
        }
    }
}
