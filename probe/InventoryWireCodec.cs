using System;
using System.Collections.Generic;
using System.Globalization;
using Sims3.Gameplay.Interfaces;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private const string InventoryWireVersion = "TS3INV1";
        private const int NetworkInventoryItemLimit = 4096;
        private sealed class PendingInventorySnapshot
        { public ulong Owner, Generation, Checksum; public int OwnershipDeferrals, LastDeferPump; public string LastDeferReason; }
        private sealed class InventoryReplayPin
        { public ulong Owner, Command, Generation; }
        private sealed class InventorySourceCommand
        { public ulong Owner, Command, Generation; }

        // Pure ordering state: a B0 pins the last A3 observed before that B0.
        // Keep those exact revisions even if later post-consumption A3s arrive.
        // No game call or yield occurs while this state is being inspected.
        private sealed class InventoryCommandBarrier
        {
            private sealed class OwnerState
            {
                public ulong Latest, Applied;
                public readonly Dictionary<ulong, PendingInventorySnapshot> History = new Dictionary<ulong, PendingInventorySnapshot>();
                public readonly List<InventoryReplayPin> Pins = new List<InventoryReplayPin>();
            }
            private readonly Dictionary<ulong, OwnerState> mOwners = new Dictionary<ulong, OwnerState>();
            private readonly Dictionary<string, InventoryReplayPin> mPins = new Dictionary<string, InventoryReplayPin>();
            private readonly Dictionary<string, InventorySourceCommand> mSources = new Dictionary<string, InventorySourceCommand>();
            private readonly Dictionary<ulong, ulong> mPublications = new Dictionary<ulong, ulong>();
            private static string Key(ulong owner, ulong command) { return owner + ":" + command; }
            private OwnerState State(ulong owner)
            { OwnerState state; if (!mOwners.TryGetValue(owner, out state)) { state = new OwnerState(); mOwners.Add(owner, state); } return state; }
            public void Clear() { mOwners.Clear(); mPins.Clear(); mSources.Clear(); mPublications.Clear(); }
            public ulong AppliedGeneration(ulong owner) { return State(owner).Applied; }
            public void ResetOwner(ulong owner)
            {
                foreach (string key in new List<string>(mPins.Keys)) if (mPins[key].Owner == owner) mPins.Remove(key);
                foreach (string key in new List<string>(mSources.Keys)) if (mSources[key].Owner == owner) mSources.Remove(key);
                mOwners.Remove(owner); mPublications.Remove(owner);
            }
            public void Announce(ulong owner, ulong generation, ulong checksum)
            {
                if (generation == 0) throw new InvalidOperationException("inventory announcement has no generation");
                OwnerState state = State(owner); PendingInventorySnapshot previous;
                if (state.History.TryGetValue(generation, out previous))
                { if (previous.Checksum != checksum) throw new InvalidOperationException("inventory generation has conflicting checksums"); }
                else if (generation >= state.Applied)
                    state.History.Add(generation, new PendingInventorySnapshot { Owner = owner, Generation = generation, Checksum = checksum });
                if (generation > state.Latest) state.Latest = generation;
                Prune(state);
            }
            public void Pin(ulong owner, ulong command)
            {
                string key = Key(owner, command);
                if (mPins.ContainsKey(key)) return;
                OwnerState state = State(owner);
                if (command == 0 || state.Latest == 0) throw new InvalidOperationException("B0 arrived without a preceding inventory A3 baseline");
                if (mPins.Count >= 128) throw new InvalidOperationException("inventory replay pin queue exceeded 128 commands");
                InventoryReplayPin pin = new InventoryReplayPin { Owner = owner, Command = command, Generation = state.Latest };
                if (state.Applied > pin.Generation) throw new InvalidOperationException("inventory advanced past the command baseline before pinning");
                state.Pins.Add(pin); mPins.Add(key, pin);
            }
            public bool HasPin(ulong owner, ulong command) { return mPins.ContainsKey(Key(owner, command)); }
            public bool Ready(ulong owner, ulong command)
            {
                InventoryReplayPin pin;
                if (!mPins.TryGetValue(Key(owner, command), out pin)) return false;
                OwnerState state = State(owner);
                // A later B0 cannot leapfrog the first pending command even if
                // their inventory revision happens to be identical.
                return state.Pins.Count != 0 && Object.ReferenceEquals(state.Pins[0], pin) && state.Applied >= pin.Generation;
            }
            public void Release(ulong owner, ulong command)
            {
                string key = Key(owner, command); InventoryReplayPin pin;
                if (!mPins.TryGetValue(key, out pin)) return;
                OwnerState state = State(owner); state.Pins.Remove(pin); mPins.Remove(key); Prune(state);
            }
            public PendingInventorySnapshot Select(ulong owner)
            {
                OwnerState state = State(owner);
                ulong wanted = state.Pins.Count == 0 ? state.Latest : state.Pins[0].Generation;
                if (wanted == 0 || state.Applied >= wanted) return null;
                PendingInventorySnapshot snapshot;
                if (!state.History.TryGetValue(wanted, out snapshot)) throw new InvalidOperationException("inventory command baseline history is missing");
                return snapshot;
            }
            public List<PendingInventorySnapshot> SelectAll()
            {
                List<PendingInventorySnapshot> selected = new List<PendingInventorySnapshot>();
                foreach (ulong owner in mOwners.Keys) { PendingInventorySnapshot snapshot = Select(owner); if (snapshot != null) selected.Add(snapshot); }
                return selected;
            }
            public void Applied(ulong owner, ulong generation)
            {
                OwnerState state = State(owner);
                if (generation < state.Applied || !state.History.ContainsKey(generation) ||
                    (state.Pins.Count != 0 && generation > state.Pins[0].Generation))
                    throw new InvalidOperationException("inventory apply would cross a pending command baseline");
                state.Applied = generation; Prune(state);
            }
            public bool HasApplied(ulong owner) { return State(owner).Applied != 0; }
            private static void Prune(OwnerState state)
            {
                Dictionary<ulong, bool> keep = new Dictionary<ulong, bool>();
                keep[state.Latest] = true; keep[state.Applied] = true;
                foreach (InventoryReplayPin pin in state.Pins) keep[pin.Generation] = true;
                List<ulong> remove = new List<ulong>();
                foreach (ulong generation in state.History.Keys) if (!keep.ContainsKey(generation)) remove.Add(generation);
                foreach (ulong generation in remove) state.History.Remove(generation);
            }
            public bool TryAcquirePublication(ulong owner, ulong command)
            {
                if (mPublications.ContainsKey(owner)) return false;
                foreach (InventorySourceCommand pending in mSources.Values)
                    if (pending.Owner == owner && pending.Command != command) return false;
                mPublications.Add(owner, command); return true;
            }
            public void ReleasePublication(ulong owner, ulong command)
            { ulong current; if (mPublications.TryGetValue(owner, out current) && current == command) mPublications.Remove(owner); }
            public bool IsPublishing(ulong owner) { return mPublications.ContainsKey(owner); }
            public void Prepared(ulong owner, ulong command, ulong generation)
            {
                string key = Key(owner, command);
                if (command == 0 || generation == 0) throw new InvalidOperationException("inventory source command has no baseline");
                if (!mSources.ContainsKey(key) && mSources.Count >= 64) throw new InvalidOperationException("inventory source command queue exceeded 64 commands");
                InventorySourceCommand previous;
                if (mSources.TryGetValue(key, out previous) && previous.Generation != generation)
                    throw new InvalidOperationException("inventory source command changed its prepared baseline");
                mSources[key] = new InventorySourceCommand { Owner = owner, Command = command, Generation = generation };
            }
            public bool CanSend(ulong owner, ulong command) { return !IsPublishing(owner) && mSources.ContainsKey(Key(owner, command)); }
            public void ReleaseSource(ulong owner, ulong command) { mSources.Remove(Key(owner, command)); }
            public List<InventorySourceCommand> Sources() { return new List<InventorySourceCommand>(mSources.Values); }
        }
        private sealed class InventoryReplicaItem
        {
            public ulong OriginOwner, Token, ParentOwner, ParentToken;
            public uint Stack;
            public bool Hidden;
            public string Type;
            public int TableIndex;
            public IGameObject Object;
        }
        private sealed class InventoryManifest
        {
            public ulong Owner, Generation, StateHash;
            public int Capacity;
            public string PackageFingerprint;
            public readonly List<InventoryReplicaItem> Items = new List<InventoryReplicaItem>();
        }

        private static void ValidateInventoryManifest(InventoryManifest manifest)
        {
            if (manifest == null || manifest.Owner <= PlayerNetworkBase || manifest.Owner > PlayerNetworkBase + 2 ||
                manifest.Generation == 0 || manifest.Capacity < 0 || manifest.Items.Count > NetworkInventoryItemLimit)
                throw new InvalidOperationException("invalid inventory manifest header");
            string fingerprint = manifest.PackageFingerprint;
            int colon = fingerprint == null ? -1 : fingerprint.IndexOf(':');
            if (colon < 1 || fingerprint.Length - colon - 1 != 16)
                throw new InvalidOperationException("invalid inventory package fingerprint");
            ulong bytes;
            if (!UInt64.TryParse(fingerprint.Substring(0, colon), out bytes) || bytes == 0 || bytes > 268435456UL)
                throw new InvalidOperationException("inventory package size is invalid");
            for (int i = colon + 1; i < fingerprint.Length; ++i)
                if (!((fingerprint[i] >= '0' && fingerprint[i] <= '9') || (fingerprint[i] >= 'a' && fingerprint[i] <= 'f')))
                    throw new InvalidOperationException("invalid inventory package checksum");
            Dictionary<string, InventoryReplicaItem> tokens = new Dictionary<string, InventoryReplicaItem>();
            Dictionary<int, bool> indices = new Dictionary<int, bool>();
            Dictionary<string, bool> stacks = new Dictionary<string, bool>();
            foreach (InventoryReplicaItem item in manifest.Items)
            {
                if (item == null || item.OriginOwner <= PlayerNetworkBase || item.OriginOwner > PlayerNetworkBase + 2 || item.Token == 0 ||
                    (item.ParentToken == 0 ? item.ParentOwner != 0 : item.ParentOwner <= PlayerNetworkBase || item.ParentOwner > PlayerNetworkBase + 2) ||
                    item.Stack == 0 || item.TableIndex < 0 || item.TableIndex >= 32768 || String.IsNullOrEmpty(item.Type) || item.Type.Length > 4096 ||
                    tokens.ContainsKey(item.OriginOwner + ":" + item.Token) || indices.ContainsKey(item.TableIndex))
                    throw new InvalidOperationException("inventory manifest contains invalid/duplicate item identity");
                tokens.Add(item.OriginOwner + ":" + item.Token, item); indices.Add(item.TableIndex, true);
                bool hidden;
                string stackKey = item.ParentOwner + ":" + item.ParentToken + ":" + item.Stack;
                if (stacks.TryGetValue(stackKey, out hidden) && hidden != item.Hidden)
                    throw new InvalidOperationException("inventory stack hidden state is inconsistent");
                stacks[stackKey] = item.Hidden;
            }
            foreach (InventoryReplicaItem item in manifest.Items)
            {
                InventoryReplicaItem parent = item; int depth = 0;
                while (parent.ParentToken != 0)
                {
                    if (++depth > 12 || !tokens.TryGetValue(parent.ParentOwner + ":" + parent.ParentToken, out parent))
                        throw new InvalidOperationException("inventory parent identity is missing or cyclic");
                }
            }
        }

        private static string EncodeInventoryManifest(InventoryManifest manifest)
        {
            ValidateInventoryManifest(manifest);
            WireWriter writer = new WireWriter();
            writer.Token(InventoryWireVersion);
            writer.Token(manifest.Owner.ToString(CultureInfo.InvariantCulture));
            writer.Token(manifest.Generation.ToString(CultureInfo.InvariantCulture));
            writer.Token(manifest.StateHash.ToString(CultureInfo.InvariantCulture));
            writer.Token(manifest.Capacity.ToString(CultureInfo.InvariantCulture));
            writer.Token(manifest.PackageFingerprint);
            writer.Count(manifest.Items.Count);
            foreach (InventoryReplicaItem item in manifest.Items)
            {
                writer.Token(item.OriginOwner.ToString(CultureInfo.InvariantCulture)); writer.Token(item.Token.ToString(CultureInfo.InvariantCulture));
                writer.Token(item.ParentOwner.ToString(CultureInfo.InvariantCulture)); writer.Token(item.ParentToken.ToString(CultureInfo.InvariantCulture));
                writer.Token(item.Stack.ToString(CultureInfo.InvariantCulture));
                writer.Token(item.Hidden ? "1" : "0"); writer.Token(item.Type); writer.Count(item.TableIndex);
            }
            return writer.Text.ToString();
        }

        private static InventoryManifest DecodeInventoryManifest(string payload, ulong owner, ulong generation)
        {
            WireReader reader = new WireReader(payload);
            if (reader.Token() != InventoryWireVersion) throw new InvalidOperationException("unsupported inventory wire version");
            InventoryManifest manifest = new InventoryManifest();
            manifest.Owner = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture);
            manifest.Generation = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture);
            manifest.StateHash = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture);
            manifest.Capacity = Int32.Parse(reader.Token(), CultureInfo.InvariantCulture);
            manifest.PackageFingerprint = reader.Token();
            int count = reader.Count(NetworkInventoryItemLimit);
            for (int i = 0; i < count; ++i)
            {
                InventoryReplicaItem item = new InventoryReplicaItem();
                item.OriginOwner = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture); item.Token = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture);
                item.ParentOwner = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture); item.ParentToken = UInt64.Parse(reader.Token(), CultureInfo.InvariantCulture);
                item.Stack = UInt32.Parse(reader.Token(), CultureInfo.InvariantCulture);
                string hidden = reader.Token();
                if (hidden != "0" && hidden != "1") throw new InvalidOperationException("invalid inventory hidden flag");
                item.Hidden = hidden == "1"; item.Type = reader.Token(); item.TableIndex = reader.Count(32767);
                manifest.Items.Add(item);
            }
            reader.End();
            if (manifest.Owner != owner || manifest.Generation != generation) throw new InvalidOperationException("inventory manifest announcement mismatch");
            ValidateInventoryManifest(manifest); return manifest;
        }

        // The transaction is independent from EA's destructive ImportContent.
        // Native import happens in a detached staging Inventory, then this plan
        // moves the validated objects into the real Inventory without yielding.
        private interface IInventoryReplicaTransaction
        {
            bool CanCommit { get; }
            int Capacity { get; set; }
            List<InventoryReplicaItem> Capture();
            bool Remove(InventoryReplicaItem item);
            bool Add(InventoryReplicaItem item, Dictionary<uint, uint> stacks);
            bool Contains(InventoryReplicaItem item);
            void Destroy(InventoryReplicaItem item);
        }

        private static bool CommitInventoryReplica(IInventoryReplicaTransaction transaction, InventoryManifest manifest, out string reason)
        {
            ValidateInventoryManifest(manifest);
            reason = null;
            if (!transaction.CanCommit) return false;
            List<InventoryReplicaItem> previous = transaction.Capture();
            List<InventoryReplicaItem> added = new List<InventoryReplicaItem>();
            int oldCapacity = transaction.Capacity;
            try
            {
                transaction.Capacity = manifest.Capacity;
                foreach (InventoryReplicaItem item in previous)
                {
                    if (!transaction.CanCommit) throw new InvalidOperationException("interaction began during inventory commit");
                    if (!transaction.Remove(item)) throw new InvalidOperationException("could not detach previous inventory item");
                }
                Dictionary<uint, uint> stacks = new Dictionary<uint, uint>();
                foreach (InventoryReplicaItem item in manifest.Items)
                {
                    if (item.ParentToken != 0) continue;
                    if (!transaction.CanCommit) throw new InvalidOperationException("interaction began during inventory commit");
                    // An EA callback can throw after inserting the object. Record
                    // it before Add so rollback also handles that partial insert.
                    added.Add(item);
                    if (item.Object == null || !transaction.Add(item, stacks)) throw new InvalidOperationException("could not install imported inventory item");
                }
                List<InventoryReplicaItem> current = transaction.Capture();
                int topCount = 0; foreach (InventoryReplicaItem item in manifest.Items) if (item.ParentToken == 0) ++topCount;
                if (current.Count != topCount) throw new InvalidOperationException("inventory item count did not converge");
                foreach (InventoryReplicaItem item in manifest.Items)
                    if (item.ParentToken == 0 && !transaction.Contains(item)) throw new InvalidOperationException("imported inventory item missing after commit");
            }
            catch (Exception error)
            {
                bool restored = true;
                // Remove only objects installed by this transaction. No item is
                // destroyed until the complete replacement has been verified.
                foreach (InventoryReplicaItem item in added)
                    try { if (transaction.Contains(item) && !transaction.Remove(item)) restored = false; } catch { restored = false; }
                transaction.Capacity = oldCapacity;
                Dictionary<uint, uint> oldStacks = new Dictionary<uint, uint>();
                List<InventoryReplicaItem> survivors = transaction.Capture();
                foreach (InventoryReplicaItem old in previous)
                    foreach (InventoryReplicaItem survivor in survivors)
                        if (Object.ReferenceEquals(old.Object, survivor.Object)) oldStacks[old.Stack] = survivor.Stack;
                foreach (InventoryReplicaItem item in previous)
                    try { if (!transaction.Contains(item) && !transaction.Add(item, oldStacks)) restored = false; } catch { restored = false; }
                reason = error.GetType().Name + ": " + error.Message + (restored ? "; rollback restored previous inventory" : "; rollback incomplete");
                return false;
            }
            foreach (InventoryReplicaItem item in previous) transaction.Destroy(item);
            return true;
        }
    }
}
