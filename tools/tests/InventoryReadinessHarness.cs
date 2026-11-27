using System;
using System.Collections.Generic;
using Sims3.Gameplay;
using Sims3.Gameplay.Abstracts;
using Sims3.Gameplay.Interfaces;
using Sims3.SimIFace;
using Sims3.SimIFace.CustomContent;

namespace Sims3.SimIFace
{
    public struct ObjectGuid { public ulong Value; }
    public static class Simulator
    {
        public static int Sleeps;
        public static void Sleep(uint ticks) { ++Sleeps; }
    }
}
namespace Sims3.SimIFace.CustomContent
{
    public sealed class ObjectIdTable
    {
        public ObjectGuid[] Ids;
        public int Count { get { return Ids.Length; } }
        public ObjectGuid this[int index] { get { return Ids[index]; } }
    }
}
namespace Sims3.Gameplay.Interfaces { public interface IGameObject { bool HasBeenDestroyed { get; } } }
namespace Sims3.Gameplay
{
    public sealed class Inventory { }
}
namespace Sims3.Gameplay.Abstracts
{
    public static class GameObject
    {
        public static readonly Dictionary<ulong, IGameObject> Objects = new Dictionary<ulong, IGameObject>();
        public static readonly Dictionary<ulong, int> ReadyAt = new Dictionary<ulong, int>();
        public static T GetObject<T>(ObjectGuid id) where T : class, IGameObject
        {
            IGameObject value; int ready;
            if (!Objects.TryGetValue(id.Value, out value)) return null;
            if (ReadyAt.TryGetValue(id.Value, out ready) && Simulator.Sleeps < ready) return null;
            return value as T;
        }
    }
}
namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private sealed class ItemA : IGameObject { public bool Destroyed; public bool HasBeenDestroyed { get { return Destroyed; } } }
        private sealed class ItemB : IGameObject { public bool HasBeenDestroyed { get { return false; } } }
        private sealed class InventoryReplicaItem { public int TableIndex; public string Type; public IGameObject Object; }
        private static bool MultiplayerSessionFailed, sNetworkWorldReady;
        private static string WireTypeId(Type value) { return value.FullName; }
        private static string DescribeImportedInventoryItem(InventoryReplicaItem item, Inventory stage, ObjectIdTable objects)
        { return "index=" + item.TableIndex + " expected=" + item.Type; }
        private static int Assertions;
        private static void Check(bool value, string reason) { ++Assertions; if (!value) throw new Exception(reason); }
        private static void Reject(Action action, string expected)
        {
            string error = null;
            try { action(); } catch (InvalidOperationException failure) { error = failure.Message; }
            Check(error != null && error.Contains(expected), "expected error: " + expected + "; actual: " + error);
        }
        private static void Reset()
        { GameObject.Objects.Clear(); GameObject.ReadyAt.Clear(); Simulator.Sleeps = 0; MultiplayerSessionFailed = false; sNetworkWorldReady = true; }
        private static InventoryReplicaItem Item(int index)
        { return new InventoryReplicaItem { TableIndex = index, Type = typeof(ItemA).FullName }; }
        public static void Main()
        {
            ObjectIdTable table = new ObjectIdTable { Ids = new ObjectGuid[] { new ObjectGuid { Value = 11 }, new ObjectGuid { Value = 22 } } };
            Inventory stage = new Inventory();
            Reset(); ItemA initialized = new ItemA(); GameObject.Objects[11] = initialized; GameObject.ReadyAt[11] = 3;
            InventoryReplicaItem pending = Item(0);
            ResolveImportedInventoryItems(new List<InventoryReplicaItem> { pending }, stage, table);
            Check(Simulator.Sleeps == 3 && Object.ReferenceEquals(pending.Object, initialized), "normal script readiness must resolve after bounded cooperative yields");

            Reset(); ItemA immediate = new ItemA(); GameObject.Objects[11] = immediate;
            pending = Item(0); ResolveImportedInventoryItems(new List<InventoryReplicaItem> { pending }, stage, table);
            Check(Simulator.Sleeps == 0 && Object.ReferenceEquals(pending.Object, immediate), "already initialized inventory must not yield");
            ItemA rebound = new ItemA(); immediate.Destroyed = true; GameObject.Objects[22] = rebound; pending.TableIndex = 1;
            ResolveImportedInventoryItems(new List<InventoryReplicaItem> { pending }, stage, table);
            Check(Object.ReferenceEquals(pending.Object, rebound), "post-import resolution must use current remapped ID rather than a stale pre-import proxy");

            Reset(); GameObject.Objects[11] = new ItemA(); GameObject.ReadyAt[11] = 2;
            GameObject.Objects[22] = new ItemA(); GameObject.ReadyAt[22] = 8;
            List<InventoryReplicaItem> two = new List<InventoryReplicaItem> { Item(0), Item(1) };
            ResolveImportedInventoryItems(two, stage, table);
            Check(Simulator.Sleeps == 8 && two[0].Object != null && two[1].Object != null, "readiness yield budget must apply to the entire inventory rather than each item");

            Reset(); pending = Item(0);
            Reject(delegate { ResolveImportedInventoryItems(new List<InventoryReplicaItem> { pending }, stage, table); }, "not ready after 120 yields");
            Check(Simulator.Sleeps == 120 && pending.Object == null, "missing native object must fail at the bound without recreating an item");

            Reset(); ItemA destroyed = new ItemA { Destroyed = true }; pending = Item(0); pending.Object = destroyed;
            Reject(delegate { ResolveImportedInventoryItems(new List<InventoryReplicaItem> { pending }, stage, table); }, "was destroyed");
            Check(Simulator.Sleeps == 0 && Object.ReferenceEquals(pending.Object, destroyed), "EA-rejected object must retain cleanup reference and fail immediately");

            Reset(); GameObject.Objects[11] = new ItemB(); pending = Item(0);
            Reject(delegate { ResolveImportedInventoryItems(new List<InventoryReplicaItem> { pending }, stage, table); }, "type/lifetime mismatch");
            Check(Simulator.Sleeps == 0, "a different native type must never be accepted as readiness fallback");

            Reset(); pending = Item(-1);
            Reject(delegate { ResolveImportedInventoryItems(new List<InventoryReplicaItem> { pending }, stage, table); }, "table index is invalid");
            Check(Simulator.Sleeps == 0, "invalid remap index must fail immediately");

            Reset(); MultiplayerSessionFailed = true; pending = Item(0);
            Reject(delegate { ResolveImportedInventoryItems(new List<InventoryReplicaItem> { pending }, stage, table); }, "session shutdown");
            Check(Simulator.Sleeps == 0, "session failure must interrupt native readiness wait");
            Reset(); sNetworkWorldReady = false; pending = Item(0);
            Reject(delegate { ResolveImportedInventoryItems(new List<InventoryReplicaItem> { pending }, stage, table); }, "session shutdown");
            Check(Simulator.Sleeps == 0, "world teardown must interrupt native readiness wait");
            Console.WriteLine("InventoryReadinessHarness: " + Assertions + " assertions passed using the production resolver; no game loaded.");
        }
    }
}
