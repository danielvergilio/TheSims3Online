using System;
using System.Collections.Generic;
using System.Globalization;
using System.Reflection;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.CAS;
using Sims3.Gameplay.EventSystem;
using Sims3.Gameplay.Interfaces;
using Sims3.Gameplay.Interactions;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private const uint InteractionEventJournal = 0xffffffac;
        private const string InteractionEventJournalVersion = "TS3EVENT1";
        private const int InteractionEventQueueLimit = 256;
        private static bool sInteractionTraceStarted;
        private static ulong sInteractionTraceSequence;
        private static readonly List<EventListener> sInteractionTraceListeners = new List<EventListener>();
        private static readonly List<InteractionEventRecord> sInteractionTracePending = new List<InteractionEventRecord>();
        private static readonly Dictionary<ulong, ulong> sInteractionTraceReceived = new Dictionary<ulong, ulong>();
        private static readonly Dictionary<ulong, ulong> sInteractionTraceReceivedHashes = new Dictionary<ulong, ulong>();
        private static readonly Dictionary<string, InteractionEventComparison> sInteractionTraceComparisons = new Dictionary<string, InteractionEventComparison>();
        private static readonly Queue<string> sInteractionTraceComparisonOrder = new Queue<string>();

        private sealed class InteractionEventRecord
        {
            public uint Event, Count = 1;
            public ulong RootSim, RootId, Actor;
            public string Type, Target, Values, Proof;
        }

        private sealed class InteractionEventComparison
        {
            public ulong Root, Id, Actor, OwnerCount, ReplicaCount;
            public uint Event;
            public bool Reported;
        }

        private static void StartInteractionTrace()
        {
            StopInteractionTrace();
            if (!PlayerModeEnabled || MultiplayerSessionFailed) return;
            sInteractionTraceStarted = true;
            try
            {
                Dictionary<uint, bool> registered = new Dictionary<uint, bool>();
                foreach (EventTypeId kind in Enum.GetValues(typeof(EventTypeId)))
                {
                    uint number = (uint)kind;
                    if (number == 0 || registered.ContainsKey(number)) continue;
                    if (registered.Count >= 4096) throw new InvalidOperationException("too many engine event types");
                    registered.Add(number, true);
                    EventListener listener = EventTracker.AddListener(kind, OnInteractionTraceEvent);
                    if (listener == null) throw new InvalidOperationException("engine event listener was not registered: " + kind);
                    sInteractionTraceListeners.Add(listener);
                }
                Log("interaction event trace enabled eventTypes=" + registered.Count + " owner-journal=True replay-side-effects=False");
            }
            catch (Exception ex) { FailMultiplayerSession("INTERACTION_TRACE_SUBSCRIBE", ex.GetType().Name + ": " + ex.Message); }
        }

        private static void StopInteractionTrace()
        {
            sInteractionTraceStarted = false;
            foreach (EventListener listener in sInteractionTraceListeners)
            {
                try { EventTracker.RemoveListener(listener); }
                catch (Exception ex) { Log("interaction event trace unsubscribe error=" + ex.GetType().Name + " " + ex.Message); }
            }
            sInteractionTraceListeners.Clear(); sInteractionTracePending.Clear(); sInteractionTraceReceived.Clear(); sInteractionTraceReceivedHashes.Clear();
            sInteractionTraceComparisons.Clear(); sInteractionTraceComparisonOrder.Clear();
            sInteractionTraceSequence = 0;
        }

        private static bool IsTraceScalar(Type type)
        {
            return type.IsEnum || type == typeof(string) || type == typeof(bool) || type == typeof(char) ||
                type == typeof(byte) || type == typeof(sbyte) || type == typeof(short) || type == typeof(ushort) ||
                type == typeof(int) || type == typeof(uint) || type == typeof(long) || type == typeof(ulong) ||
                type == typeof(float) || type == typeof(double) || type == typeof(decimal);
        }

        private static string CaptureTraceValues(Event value)
        {
            List<FieldInfo> fields = new List<FieldInfo>();
            for (Type type = value.GetType(); type != null && type != typeof(Event) && type != typeof(object); type = type.BaseType)
                foreach (FieldInfo field in type.GetFields(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly))
                    if (!field.IsStatic && IsTraceScalar(field.FieldType)) fields.Add(field);
            if (fields.Count > 64) throw new InvalidOperationException("event contains too many scalar fields");
            fields.Sort(delegate(FieldInfo left, FieldInfo right) { return String.CompareOrdinal(left.DeclaringType.FullName + "." + left.Name, right.DeclaringType.FullName + "." + right.Name); });
            WireWriter writer = new WireWriter(); writer.Count(fields.Count);
            foreach (FieldInfo field in fields)
            {
                WireWriteValue(writer, field.DeclaringType.FullName + "." + field.Name, 0);
                WireWriteValue(writer, field.GetValue(value), 0);
            }
            return writer.Text.ToString();
        }

        private static string TraceTarget(IGameObject target)
        {
            if (target == null) return "none";
            Sim sim = target as Sim;
            if (sim != null && sim.SimDescription != null) return "sim:" + NetworkSimId(sim.SimDescription);
            // The journal is observational: a newly created item may not exist
            // in the peer yet. Never resolve it to a different nearby object.
            return target.GetType().FullName + "|source-object=" + target.ObjectId.Value;
        }

        private static bool SameTraceRecord(InteractionEventRecord left, InteractionEventRecord right)
        {
            return left.Event == right.Event && left.RootSim == right.RootSim && left.RootId == right.RootId && left.Actor == right.Actor &&
                left.Type == right.Type && left.Target == right.Target && left.Values == right.Values && left.Proof == right.Proof;
        }

        private static ListenerAction OnInteractionTraceEvent(Event value)
        {
            if (!sInteractionTraceStarted || MultiplayerSessionFailed || value == null) return ListenerAction.Keep;
            try
            {
                Sim taskActor; InteractionInstance interaction; ulong root, id;
                string proof = "actor-owner";
                Sim actor = value.Actor as Sim;
                bool replica = false;
                if (TryResolveDecisionExecution(true, out taskActor, out interaction, out root, out id))
                {
                    SimDescription commandOwner = FindNetworkSim(root);
                    if (commandOwner == null) return ListenerAction.Keep;
                    replica = !IsLocalPlayerSim(commandOwner);
                    if (actor == null) actor = taskActor;
                    proof = "simulator-task";
                }
                else
                {
                    if (actor == null || actor.SimDescription == null || !IsLocalPlayerSim(actor.SimDescription)) return ListenerAction.Keep;
                    root = NetworkSimId(actor.SimDescription); id = 0;
                }
                // Rootless ambient events have no shared interaction to compare.
                // They are diagnostic only and otherwise generate a continuous
                // event artifact stream that delays playable commands over WSS.
                if (PlayerNetworkTransportEnabled && id == 0) return ListenerAction.Keep;
                InteractionEventRecord record = new InteractionEventRecord { Event = (uint)value.Id, RootSim = root, RootId = id,
                    Actor = actor == null || actor.SimDescription == null ? 0 : NetworkSimId(actor.SimDescription),
                    Type = value.GetType().FullName, Target = TraceTarget(value.TargetObject), Values = CaptureTraceValues(value), Proof = proof };
                if (replica)
                {
                    TrackInteractionEventComparison(record.RootSim, record.RootId, record.Actor, record.Event, 1, false);
                    Log("interaction replica event observed root=" + root + ":" + id + " actor=" + record.Actor + " event=" + record.Event + " type=" + record.Type + " values=" + record.Values);
                    return ListenerAction.Keep;
                }
                if (sInteractionTracePending.Count != 0)
                {
                    InteractionEventRecord previous = sInteractionTracePending[sInteractionTracePending.Count - 1];
                    if (SameTraceRecord(previous, record) && previous.Count < UInt32.MaxValue) { ++previous.Count; return ListenerAction.Keep; }
                }
                if (sInteractionTracePending.Count >= InteractionEventQueueLimit)
                    throw new InvalidOperationException("authoritative event journal exceeded its bound");
                sInteractionTracePending.Add(record);
            }
            catch (Exception ex) { FailMultiplayerSession("INTERACTION_TRACE_EVENT", ex.GetType().Name + ": " + ex.Message); }
            return ListenerAction.Keep;
        }

        private static string InteractionJournalPath(ulong owner, ulong sequence)
        { return sPlayerSessionDirectory + "\\events\\" + owner + "-" + sequence + ".wire"; }

        private static string CaptureEventJournal(ulong owner, ulong sequence, List<InteractionEventRecord> records)
        {
            WireWriter writer = new WireWriter(); writer.Token(InteractionEventJournalVersion);
            writer.Token(owner.ToString(CultureInfo.InvariantCulture)); writer.Token(sequence.ToString(CultureInfo.InvariantCulture)); writer.Count(records.Count);
            foreach (InteractionEventRecord record in records)
            {
                writer.Token(record.Event.ToString(CultureInfo.InvariantCulture)); writer.Token(record.Count.ToString(CultureInfo.InvariantCulture));
                writer.Token(record.RootSim.ToString(CultureInfo.InvariantCulture)); writer.Token(record.RootId.ToString(CultureInfo.InvariantCulture));
                writer.Token(record.Actor.ToString(CultureInfo.InvariantCulture));
                WireWriteValue(writer, record.Type, 0); WireWriteValue(writer, record.Target, 0); WireWriteValue(writer, record.Values, 0); WireWriteValue(writer, record.Proof, 0);
            }
            return writer.Text.ToString();
        }

        private static void PollInteractionTrace()
        {
            if (!sInteractionTraceStarted || MultiplayerSessionFailed) return;
            try
            {
                ReportInteractionEventComparisons();
                if (sInteractionTracePending.Count == 0) return;
                ulong owner = PlayerNetworkBase + (ulong)sPlayerSlot;
                ulong sequence = sInteractionTraceSequence;
                NextEpochSequence(ref sequence);
                List<InteractionEventRecord> batch = sInteractionTracePending.GetRange(0, Math.Min(64, sInteractionTracePending.Count));
                string payload = CaptureEventJournal(owner, sequence, batch);
                if (!NativeCreateDirectory(sPlayerSessionDirectory + "\\events")) throw new InvalidOperationException("event journal directory is unavailable");
                WriteInteractionPayloadFile(InteractionJournalPath(owner, sequence), payload);
                if (MultiplayerSessionFailed || !PublishShared(InteractionEventJournal, owner, sequence, WireHash(payload))) return;
                sInteractionTraceSequence = sequence;
                sInteractionTracePending.RemoveRange(0, batch.Count);
                Log("interaction owner event journal sent owner=" + owner + " seq=" + sequence + " records=" + batch.Count);
            }
            catch (Exception ex) { FailMultiplayerSession("INTERACTION_TRACE_SEND", ex.GetType().Name + ": " + ex.Message); }
        }

        private static void ReceiveInteractionEventJournal(ulong owner, ulong sequenceValue, ulong checksum)
        {
            if (!sInteractionTraceStarted || MultiplayerSessionFailed || sequenceValue == 0 || owner <= PlayerNetworkBase || owner > PlayerNetworkBase + 8) return;
            if (PlayerNetworkTransportEnabled && (sequenceValue >> 32) != PlayerIncarnation((int)(owner - PlayerNetworkBase))) return;
            SimDescription description = FindNetworkSim(owner);
            if (description != null && IsLocalPlayerSim(description)) return;
            try
            {
                ulong sequence = sequenceValue, previous;
                if (sInteractionTraceReceived.TryGetValue(owner, out previous))
                {
                    if (sequence < previous) return;
                    if (sequence == previous)
                    {
                        if (sInteractionTraceReceivedHashes[owner] != checksum) throw new InvalidOperationException("event journal changed on retransmission");
                        return;
                    }
                    if (sequence != previous + 1) Log("interaction owner event journal gap owner=" + owner + " previous=" + previous + " next=" + sequence);
                }
                string payload = ReadInteractionPayloadFile(InteractionJournalPath(owner, sequence));
                if (WireHash(payload) != checksum) throw new InvalidOperationException("event journal checksum mismatch");
                WireReader reader = new WireReader(payload);
                if (reader.Token() != InteractionEventJournalVersion || UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture) != owner ||
                    UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture) != sequence) throw new InvalidOperationException("event journal identity/version mismatch");
                int count = reader.Count(64);
                List<InteractionEventRecord> records = new List<InteractionEventRecord>();
                for (int index = 0; index < count; ++index)
                {
                    uint kind = UInt32.Parse(reader.Token(), CultureInfo.InvariantCulture), repeat = UInt32.Parse(reader.Token(), CultureInfo.InvariantCulture);
                    ulong root = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture), id = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture), actor = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture);
                    string type = WireExpect<string>(WireReadValue(reader, 0)), target = WireExpect<string>(WireReadValue(reader, 0)), values = WireExpect<string>(WireReadValue(reader, 0)), proof = WireExpect<string>(WireReadValue(reader, 0));
                    if (root != owner || repeat == 0 || type == null || target == null || values == null || (proof != "actor-owner" && proof != "simulator-task"))
                        throw new InvalidOperationException("event journal contains invalid authority/context metadata");
                    records.Add(new InteractionEventRecord { Event = kind, Count = repeat, RootSim = root, RootId = id, Actor = actor, Type = type, Target = target, Values = values, Proof = proof });
                }
                reader.End();
                foreach (InteractionEventRecord record in records)
                {
                    if (record.RootId != 0 && record.Proof == "simulator-task") TrackInteractionEventComparison(record.RootSim, record.RootId, record.Actor, record.Event, record.Count, true);
                    Log("interaction owner event observed owner=" + owner + " seq=" + sequence + " event=" + record.Event + " count=" + record.Count + " root=" + record.RootSim + ":" + record.RootId + " actor=" + record.Actor + " type=" + record.Type + " target=" + record.Target + " values=" + record.Values + " proof=" + record.Proof);
                }
                sInteractionTraceReceived[owner] = sequence; sInteractionTraceReceivedHashes[owner] = checksum;
                // Intentionally no EventTracker.SendEvent: each replica already
                // runs its interaction, and re-emitting rewards/events duplicates
                // side effects and still cannot reproduce the original branch.
            }
            catch (Exception ex) { FailMultiplayerSession("INTERACTION_TRACE_RECEIVE", ex.GetType().Name + ": " + ex.Message); }
        }

        private static void TrackInteractionEventComparison(ulong root, ulong id, ulong actor, uint kind, uint count, bool owner)
        {
            string key = root + ":" + id + ":" + actor + ":" + kind;
            InteractionEventComparison comparison;
            if (!sInteractionTraceComparisons.TryGetValue(key, out comparison))
            {
                // This is a diagnostic window, not an unbounded session log.
                if (sInteractionTraceComparisons.Count >= 128)
                    sInteractionTraceComparisons.Remove(sInteractionTraceComparisonOrder.Dequeue());
                comparison = new InteractionEventComparison { Root = root, Id = id, Actor = actor, Event = kind };
                sInteractionTraceComparisons.Add(key, comparison); sInteractionTraceComparisonOrder.Enqueue(key);
            }
            if (owner) comparison.OwnerCount += count; else comparison.ReplicaCount += count;
            comparison.Reported = false;
        }

        private static void ReportInteractionEventComparisons()
        {
            foreach (InteractionEventComparison comparison in sInteractionTraceComparisons.Values)
            {
                if (comparison.Reported) continue;
                WireAction action = FindWireAction(comparison.Root, comparison.Id);
                if (action == null || action.Terminal < 2 || !action.Released) continue;
                comparison.Reported = true;
                Log("interaction event comparison root=" + comparison.Root + ":" + comparison.Id + " actor=" + comparison.Actor +
                    " event=" + comparison.Event + " owner=" + comparison.OwnerCount + " replica=" + comparison.ReplicaCount +
                    " equal=" + (comparison.OwnerCount == comparison.ReplicaCount) + " diagnostic-only=True selectable-event-filters-may-differ=True");
            }
        }
    }
}
