using System;
using System.Collections.Generic;
using System.Globalization;
using System.Reflection;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.Autonomy;
using Sims3.Gameplay.CAS;
using Sims3.Gameplay.Socializing;
using Sims3.Gameplay.Utilities;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private const uint PlayerFundsState = 0xffffffb2;
        private const uint PlayerRelationshipState = 0xffffffb3;
        private static bool sPlayerSessionStateStarted;
        private static int sPlayerSessionStatePumps, sPlayerFundsSentAt;
        private static ulong sPlayerFundsSequence, sPlayerRelationshipSequence;
        private static int sPlayerFundsLast = -1;
        private sealed class PlayerFundsSnapshot { public ulong Sequence; public int Value; public bool Applied; }
        private sealed class PlayerRelationshipSnapshot { public ulong A, B, Sequence, Reporter; public bool Applied; public object[] Ltr, Relationship; }
        private static readonly Dictionary<ulong, PlayerFundsSnapshot> sPlayerFundsSnapshots = new Dictionary<ulong, PlayerFundsSnapshot>();
        private static readonly Dictionary<string, PlayerRelationshipSnapshot> sPlayerRelationshipSnapshots = new Dictionary<string, PlayerRelationshipSnapshot>();
        private static readonly Dictionary<string, ulong> sPlayerRelationshipReporterSequences = new Dictionary<string, ulong>();
        private static readonly Dictionary<string, ulong> sPlayerRelationshipFingerprints = new Dictionary<string, ulong>();
        private static readonly Dictionary<string, int> sPlayerRelationshipSentAt = new Dictionary<string, int>();
        private static readonly Dictionary<Motive, bool> sPlayerFrozenMotives = new Dictionary<Motive, bool>();
        // Needs only. MaxEverything also changes internal commodities such as
        // fatigue/temperature, whose healthy value may be a minimum or midpoint.
        private static readonly CommodityKind[] sPlayerLockedNeeds = new CommodityKind[] {
            CommodityKind.Hunger, CommodityKind.Energy, CommodityKind.Hygiene, CommodityKind.Bladder,
            CommodityKind.Fun, CommodityKind.Social, CommodityKind.VampireThirst, CommodityKind.HorseThirst,
            CommodityKind.HorseExercise, CommodityKind.CatScratch, CommodityKind.DogDestruction,
            CommodityKind.AlienBrainPower, CommodityKind.Maintenence, CommodityKind.BatteryPower,
            CommodityKind.MermaidDermalHydration
        };
        private static FieldInfo[] sPlayerLtrFields, sPlayerRelationshipFields;

        private static void StartPlayerSessionState()
        {
            StopPlayerSessionState();
            if (!PlayerModeEnabled || MultiplayerSessionFailed) return;
            sPlayerLtrFields = PlayerRelationshipScalarFields(typeof(LongTermRelationship));
            sPlayerRelationshipFields = PlayerRelationshipScalarFields(typeof(Relationship));
            sPlayerSessionStateStarted = true;
            Log("player session state enabled needs=max decay=False aging=False funds=" + (PlayerNetworkTransportEnabled ? "server-committed" : "owner") +
                " relationships=" + (PlayerNetworkTransportEnabled ? "server-selected-reporter" : "host-idle-scalars"));
        }

        private static void StopPlayerSessionState()
        {
            sPlayerSessionStateStarted = false;
            foreach (KeyValuePair<Motive, bool> item in sPlayerFrozenMotives)
                try { item.Key.SetDecay(item.Value); } catch { }
            sPlayerFrozenMotives.Clear(); sPlayerFundsSnapshots.Clear(); sPlayerRelationshipSnapshots.Clear();
            sPlayerRelationshipReporterSequences.Clear();
            sPlayerRelationshipFingerprints.Clear(); sPlayerRelationshipSentAt.Clear();
            sPlayerSessionStatePumps = sPlayerFundsSentAt = 0;
            sPlayerFundsSequence = sPlayerRelationshipSequence = 0; sPlayerFundsLast = -1;
        }

        private static bool PlayerSessionStateIdle(SimDescription description)
        {
            return description != null && description.CreatedSim != null && !description.CreatedSim.HasBeenDestroyed &&
                !WirePositionLocked(NetworkSimId(description)) && PlayerStateCanReconcile(description.CreatedSim);
        }

        private static void LockPlayerNeeds(SimDescription description)
        {
            if (description == null) return;
            if (description.AgingEnabled) description.AgingEnabled = false;
            Sim actor = description.CreatedSim;
            if (actor == null || actor.HasBeenDestroyed || actor.Motives == null) return;
            foreach (CommodityKind kind in sPlayerLockedNeeds)
            {
                Motive motive = actor.Motives.GetMotive(kind);
                if (motive == null) continue;
                if (!sPlayerFrozenMotives.ContainsKey(motive)) sPlayerFrozenMotives.Add(motive, motive.HasDecay);
                // ForceSetMax updates existing negative motive buffs before
                // FreezeDecay changes the value. No autonomy reset is needed.
                actor.Motives.ForceSetMax(kind);
                motive.FreezeDecay(false);
            }
        }

        private static void ReceivePlayerSessionState(uint type, ulong sim, ulong sequence, ulong value)
        {
            if (!sPlayerSessionStateStarted || MultiplayerSessionFailed || sequence == 0) return;
            try
            {
                if (type == PlayerFundsState)
                {
                    if (sim <= PlayerNetworkBase || sim > PlayerNetworkBase + 8 || value > 99999999UL)
                        throw new InvalidOperationException("invalid player funds frame");
                    if (!PlayerNetworkTransportEnabled && sim == PlayerNetworkBase + (ulong)sPlayerSlot) return;
                    PlayerFundsSnapshot previous;
                    if (sPlayerFundsSnapshots.TryGetValue(sim, out previous))
                    {
                        if (sequence < previous.Sequence) return;
                        if (sequence == previous.Sequence && previous.Value != (int)value)
                            throw new InvalidOperationException("conflicting player funds revision");
                        if (PlayerNetworkTransportEnabled && sequence == previous.Sequence) return;
                    }
                    sPlayerFundsSnapshots[sim] = new PlayerFundsSnapshot { Sequence = sequence, Value = (int)value };
                    return;
                }
                if (type != PlayerRelationshipState) return;
                if (PlayerNetworkTransportEnabled)
                {
                    if (sim <= PlayerNetworkBase || sim > PlayerNetworkBase + 2)
                        throw new InvalidOperationException("invalid committed relationship reporter");
                }
                else
                {
                    if (sim != PlayerNetworkBase + 1) throw new InvalidOperationException("relationship authority is not host");
                    if (sPlayerSlot == 1) return;
                }
                int reporterSlot = PlayerNetworkTransportEnabled ? (int)(sim - PlayerNetworkBase) : 1;
                string payload = ReadInteractionPayloadFile(PlayerRelationshipPath(reporterSlot, sequence));
                if (WireHash(payload) != value) throw new InvalidOperationException("relationship checksum mismatch");
                PlayerRelationshipSnapshot snapshot = DecodePlayerRelationship(payload, sequence);
                string key = PlayerRelationshipPairKey(snapshot.A, snapshot.B);
                PlayerRelationshipSnapshot prior;
                if (PlayerNetworkTransportEnabled)
                {
                    if (sim != snapshot.A && sim != snapshot.B) throw new InvalidOperationException("relationship reporter is not a participant");
                    string reportKey = key + ":" + sim;
                    ulong priorSequence;
                    if (sPlayerRelationshipReporterSequences.TryGetValue(reportKey, out priorSequence) && priorSequence >= sequence) return;
                    sPlayerRelationshipReporterSequences[reportKey] = sequence;
                    snapshot.Reporter = sim;
                }
                else if (sPlayerRelationshipSnapshots.TryGetValue(key, out prior) && prior.Sequence >= sequence) return;
                sPlayerRelationshipSnapshots[key] = snapshot;
            }
            catch (Exception error) { FailMultiplayerSession("PLAYER_SESSION_STATE_RECEIVE", error.GetType().Name + ": " + error.Message); }
        }

        private static FieldInfo[] PlayerRelationshipScalarFields(Type type)
        {
            List<FieldInfo> fields = new List<FieldInfo>();
            foreach (FieldInfo field in type.GetFields(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly))
            {
                Type valueType = field.FieldType;
                if (!field.IsInitOnly && (valueType.IsPrimitive || valueType.IsEnum || valueType == typeof(DateAndTime))) fields.Add(field);
            }
            fields.Sort(delegate(FieldInfo left, FieldInfo right) { return String.CompareOrdinal(left.Name, right.Name); });
            return fields.ToArray();
        }

        private static void WritePlayerRelationshipFields(WireWriter writer, object instance, FieldInfo[] fields)
        {
            writer.Count(fields.Length);
            foreach (FieldInfo field in fields) { writer.Token(field.Name); WireWriteValue(writer, field.GetValue(instance), 0); }
        }

        private static object[] ReadPlayerRelationshipFields(WireReader reader, FieldInfo[] fields)
        {
            if (reader.Count(fields.Length) != fields.Length) throw new InvalidOperationException("relationship field schema mismatch");
            object[] values = new object[fields.Length];
            for (int index = 0; index < fields.Length; ++index)
            {
                if (reader.Token() != fields[index].Name) throw new InvalidOperationException("relationship field identity mismatch");
                object value = WireReadValue(reader, 0);
                if (value == null || value.GetType() != fields[index].FieldType) throw new InvalidOperationException("relationship field type mismatch");
                // AttractionScore uses +Infinity as the EA not-yet-calculated
                // sentinel. NaN is never an acceptable persisted state.
                if (value is float && Single.IsNaN((float)value)) throw new InvalidOperationException("relationship field is NaN");
                values[index] = value;
            }
            return values;
        }

        private static string PlayerRelationshipPath(ulong sequence)
        { return PlayerRelationshipPath(PlayerNetworkTransportEnabled ? sPlayerSlot : 1, sequence); }

        private static string PlayerRelationshipPath(int slot, ulong sequence)
        { return sPlayerSessionDirectory + "\\actions\\relationship-" + slot.ToString(CultureInfo.InvariantCulture) + "-" + sequence.ToString(CultureInfo.InvariantCulture) + ".wire"; }

        private static string PlayerRelationshipPairKey(ulong a, ulong b)
        { return a < b ? a + ":" + b : b + ":" + a; }

        private static string EncodePlayerRelationship(ulong a, ulong b, ulong sequence, Relationship relationship)
        {
            WireWriter writer = new WireWriter(); writer.Token("TS3RS1");
            writer.Token(a.ToString(CultureInfo.InvariantCulture)); writer.Token(b.ToString(CultureInfo.InvariantCulture));
            writer.Token(sequence.ToString(CultureInfo.InvariantCulture));
            WritePlayerRelationshipFields(writer, relationship.LTR, sPlayerLtrFields);
            WritePlayerRelationshipFields(writer, relationship, sPlayerRelationshipFields);
            return writer.Text.ToString();
        }

        private static PlayerRelationshipSnapshot DecodePlayerRelationship(string payload, ulong sequence)
        {
            WireReader reader = new WireReader(payload);
            if (reader.Token() != "TS3RS1") throw new InvalidOperationException("relationship version mismatch");
            PlayerRelationshipSnapshot result = new PlayerRelationshipSnapshot();
            result.A = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture); result.B = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture);
            result.Sequence = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture);
            if (result.A <= PlayerNetworkBase || result.A > PlayerNetworkBase + 8 || result.B <= PlayerNetworkBase ||
                result.B > PlayerNetworkBase + 8 || result.A == result.B || result.Sequence != sequence)
                throw new InvalidOperationException("relationship pair/sequence mismatch");
            result.Ltr = ReadPlayerRelationshipFields(reader, sPlayerLtrFields);
            result.Relationship = ReadPlayerRelationshipFields(reader, sPlayerRelationshipFields); reader.End();
            return result;
        }

        private static void PublishPlayerRelationships()
        {
            if (!PlayerNetworkTransportEnabled && sPlayerSlot != 1) return;
            List<int> slots = new List<int>(sPlayerSims.Keys); slots.Sort();
            for (int first = 0; first < slots.Count; ++first)
                for (int second = first + 1; second < slots.Count; ++second)
                {
                    SimDescription a = sPlayerSims[slots[first]], b = sPlayerSims[slots[second]];
                    if (!PlayerSessionStateIdle(a) || !PlayerSessionStateIdle(b)) continue;
                    Relationship relationship = Relationship.Get(a, b, false);
                    if (relationship == null || relationship.LTR == null) continue;
                    ulong aid = NetworkSimId(relationship.SimDescriptionA), bid = NetworkSimId(relationship.SimDescriptionB);
                    if (PlayerNetworkTransportEnabled && aid != PlayerNetworkBase + (ulong)sPlayerSlot && bid != PlayerNetworkBase + (ulong)sPlayerSlot) continue;
                    // Keep the source A/B orientation in the payload. The pair
                    // cache is unordered; directional timestamps are remapped.
                    string key = PlayerRelationshipPairKey(aid, bid);
                    ulong fingerprint = WireHash(EncodePlayerRelationship(aid, bid, 0, relationship)), previous;
                    int sentAt;
                    if (sPlayerRelationshipFingerprints.TryGetValue(key, out previous) && previous == fingerprint &&
                        sPlayerRelationshipSentAt.TryGetValue(key, out sentAt) && sPlayerSessionStatePumps - sentAt < 100) continue;
                    NextEpochSequence(ref sPlayerRelationshipSequence);
                    string payload = EncodePlayerRelationship(aid, bid, sPlayerRelationshipSequence, relationship);
                    WriteInteractionPayloadFile(PlayerRelationshipPath(sPlayerRelationshipSequence), payload);
                    if (!PublishShared(PlayerRelationshipState, PlayerNetworkBase + (ulong)(PlayerNetworkTransportEnabled ? sPlayerSlot : 1), sPlayerRelationshipSequence, WireHash(payload))) continue;
                    sPlayerRelationshipFingerprints[key] = fingerprint; sPlayerRelationshipSentAt[key] = sPlayerSessionStatePumps;
                }
        }

        private static void ApplyPlayerRelationship(PlayerRelationshipSnapshot snapshot)
        {
            if (PlayerNetworkTransportEnabled && snapshot.Applied) return;
            SimDescription a = FindNetworkSim(snapshot.A), b = FindNetworkSim(snapshot.B);
            if (!PlayerSessionStateIdle(a) || !PlayerSessionStateIdle(b)) return;
            Relationship relationship = Relationship.Get(a, b, true);
            if (relationship == null || relationship.LTR == null) throw new InvalidOperationException("relationship could not be created");
            bool sameOrientation = NetworkSimId(relationship.SimDescriptionA) == snapshot.A;
            bool changed = false;
            for (int index = 0; index < sPlayerLtrFields.Length; ++index)
            {
                FieldInfo field = sPlayerLtrFields[index];
                object value = PlayerRelationshipOrientedValue(sPlayerLtrFields, snapshot.Ltr, index, sameOrientation,
                    "mSimAWasBetrayed", "mSimBWasBetrayed");
                if (!Object.Equals(field.GetValue(relationship.LTR), value))
                { field.SetValue(relationship.LTR, value); changed = true; }
            }
            for (int index = 0; index < sPlayerRelationshipFields.Length; ++index)
            {
                object value = PlayerRelationshipOrientedValue(sPlayerRelationshipFields, snapshot.Relationship, index, sameOrientation,
                    "mWhenAllowedToStayOverSimA", "mWhenAllowedToStayOverSimB");
                if (!Object.Equals(sPlayerRelationshipFields[index].GetValue(relationship), value))
                { sPlayerRelationshipFields[index].SetValue(relationship, value); changed = true; }
            }
            if (changed) relationship.UpdateSocializingUI();
            snapshot.Applied = true;
        }

        private static object PlayerRelationshipOrientedValue(FieldInfo[] fields, object[] values, int index, bool sameOrientation, string a, string b)
        {
            string name = fields[index].Name;
            if (sameOrientation || (name != a && name != b)) return values[index];
            string opposite = name == a ? b : a;
            for (int other = 0; other < fields.Length; ++other) if (fields[other].Name == opposite) return values[other];
            throw new InvalidOperationException("relationship directional field schema mismatch");
        }

        private static void PollPlayerSessionState()
        {
            if (!sPlayerSessionStateStarted || !PlayerModeEnabled || MultiplayerSessionFailed) return;
            try
            {
                ++sPlayerSessionStatePumps;
                foreach (SimDescription description in sPlayerSims.Values) LockPlayerNeeds(description);
                SimDescription own;
                if (sPlayerSims.TryGetValue(sPlayerSlot, out own) && own != null && own.Household != null)
                {
                    int funds = own.Household.FamilyFunds;
                    if (funds != sPlayerFundsLast || sPlayerSessionStatePumps - sPlayerFundsSentAt >= 100)
                    {
                        NextEpochSequence(ref sPlayerFundsSequence);
                        if (PublishShared(PlayerFundsState, NetworkSimId(own), sPlayerFundsSequence, (ulong)funds))
                        { sPlayerFundsLast = funds; sPlayerFundsSentAt = sPlayerSessionStatePumps; }
                    }
                }
                foreach (KeyValuePair<ulong, PlayerFundsSnapshot> item in sPlayerFundsSnapshots)
                {
                    if (PlayerNetworkTransportEnabled && (item.Value.Applied ||
                        (item.Key == PlayerNetworkBase + (ulong)sPlayerSlot && item.Value.Sequence < sPlayerFundsSequence))) continue;
                    SimDescription description = FindNetworkSim(item.Key);
                    if (PlayerSessionStateIdle(description) && description.Household != null)
                    {
                        if (description.Household.FamilyFunds != item.Value.Value) description.Household.SetFamilyFunds(item.Value.Value, false);
                        item.Value.Applied = true;
                    }
                }
                if (sPlayerSessionStatePumps % 5 == 0) PublishPlayerRelationships();
                foreach (PlayerRelationshipSnapshot snapshot in sPlayerRelationshipSnapshots.Values) ApplyPlayerRelationship(snapshot);
            }
            catch (Exception error) { FailMultiplayerSession("PLAYER_SESSION_STATE", error.GetType().Name + ": " + error.Message); }
        }
    }
}
