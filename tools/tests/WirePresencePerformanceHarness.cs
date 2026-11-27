using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.Interactions;

namespace Sims3.Gameplay.Interactions
{
    public class InteractionInstance : IEquatable<InteractionInstance>
    {
        public static long Comparisons;
        public int Key;
        public bool Equals(InteractionInstance other) { ++Comparisons; return other != null && Key == other.Key; }
        public override bool Equals(object other) { return Equals(other as InteractionInstance); }
        public override int GetHashCode() { return Key; }
    }
}
namespace Sims3.Gameplay.ActorSystems
{
    public sealed class InteractionQueue
    {
        public readonly CountedQueue InteractionList = new CountedQueue();
        public InteractionInstance RunningInteraction, TransitionInteraction;
    }
    public sealed class CountedQueue : IEnumerable<InteractionInstance>
    {
        public static long Enumerations, Visits;
        public readonly List<InteractionInstance> Items = new List<InteractionInstance>();
        public IEnumerator<InteractionInstance> GetEnumerator() { ++Enumerations; return Enumerate().GetEnumerator(); }
        private IEnumerable<InteractionInstance> Enumerate() { foreach (InteractionInstance item in Items) { ++Visits; yield return item; } }
        IEnumerator IEnumerable.GetEnumerator() { return GetEnumerator(); }
    }
}
namespace Sims3.Gameplay.Actors
{
    public sealed class Sim { public bool HasBeenDestroyed; public Sims3.Gameplay.ActorSystems.InteractionQueue InteractionQueue; }
}
namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private sealed class WireMember { public Sim Actor; public InteractionInstance Interaction; }
        private static int Checks;
        private static void Require(bool value, string text) { ++Checks; if (!value) throw new Exception(text); }
        private static void Compare(WireMember member, bool expected, string text)
        { Require(IsWireMemberPresent(member) == expected && BaselineIsWireMemberPresent(member) == expected, text); }
        private static string Measure(WireMember member, bool baseline, int iterations)
        {
            for (int index = 0; index < 100; ++index) { if (baseline) BaselineIsWireMemberPresent(member); else IsWireMemberPresent(member); }
            InteractionInstance.Comparisons = Sims3.Gameplay.ActorSystems.CountedQueue.Enumerations = Sims3.Gameplay.ActorSystems.CountedQueue.Visits = 0;
            Stopwatch watch = Stopwatch.StartNew(); bool result = false;
            for (int index = 0; index < iterations; ++index) result ^= baseline ? BaselineIsWireMemberPresent(member) : IsWireMemberPresent(member);
            watch.Stop(); GC.KeepAlive(result);
            return "{\"milliseconds\":" + watch.Elapsed.TotalMilliseconds.ToString("F3", System.Globalization.CultureInfo.InvariantCulture) +
                ",\"queueEnumerations\":" + Sims3.Gameplay.ActorSystems.CountedQueue.Enumerations +
                ",\"queueVisits\":" + Sims3.Gameplay.ActorSystems.CountedQueue.Visits + ",\"equalityComparisons\":" + InteractionInstance.Comparisons + "}";
        }
        public static void RunTests()
        {
            Sim actor = new Sim { InteractionQueue = new Sims3.Gameplay.ActorSystems.InteractionQueue() };
            InteractionInstance target = new InteractionInstance { Key = 1 }, other = new InteractionInstance { Key = 2 };
            WireMember member = new WireMember { Actor = actor, Interaction = target };
            Compare(member, false, "absent member");
            actor.InteractionQueue.InteractionList.Items.Add(target); Compare(member, true, "queued member");
            actor.InteractionQueue.InteractionList.Items.Add(null); actor.InteractionQueue.InteractionList.Items.Add(target); Compare(member, true, "duplicates and null queue slots preserve membership");
            actor.InteractionQueue.InteractionList.Items.Clear(); actor.InteractionQueue.RunningInteraction = target; Compare(member, true, "running-only member");
            actor.InteractionQueue.RunningInteraction = null; actor.InteractionQueue.TransitionInteraction = target; Compare(member, true, "transition-only member");
            actor.InteractionQueue.TransitionInteraction = null; Compare(member, false, "live removal is visible immediately");
            actor.InteractionQueue.InteractionList.Items.Add(target); Compare(member, true, "late insertion is visible immediately");
            actor.InteractionQueue.InteractionList.Items.Clear(); actor.InteractionQueue.InteractionList.Items.Add(new InteractionInstance { Key = target.Key }); Compare(member, true, "generic equality matches List.Contains semantics");
            member.Interaction = null; Compare(member, false, "null target never matches null running pointer");
            member.Interaction = other; Compare(member, false, "unrelated member remains absent");
            actor.HasBeenDestroyed = true; Compare(member, false, "destroyed actor"); actor.HasBeenDestroyed = false;
            actor.InteractionQueue = null; Compare(member, false, "missing queue"); member.Actor = null; Compare(member, false, "missing actor");
            actor = new Sim { InteractionQueue = new Sims3.Gameplay.ActorSystems.InteractionQueue() };
            for (int index = 1; index <= 64; ++index) actor.InteractionQueue.InteractionList.Items.Add(new InteractionInstance { Key = index });
            target = actor.InteractionQueue.InteractionList.Items[63]; member = new WireMember { Actor = actor, Interaction = target };
            actor.InteractionQueue.RunningInteraction = target;
            string runningBefore = Measure(member, true, 10000), runningAfter = Measure(member, false, 10000);
            Require(Sims3.Gameplay.ActorSystems.CountedQueue.Enumerations == 0, "running presence no longer enumerates or clones the queue");
            actor.InteractionQueue.RunningInteraction = null;
            string queuedBefore = Measure(member, true, 10000), queuedAfter = Measure(member, false, 10000);
            Require(InteractionInstance.Comparisons == 640000, "queued membership is linear rather than quadratic deduplication");
            Console.WriteLine("{\"checks\":" + Checks + ",\"queueLength\":64,\"iterations\":10000,\"runningBefore\":" + runningBefore +
                ",\"runningAfter\":" + runningAfter + ",\"queuedBefore\":" + queuedBefore + ",\"queuedAfter\":" + queuedAfter + "}");
        }
    }
}
public static class Program { public static int Main() { try { TS3MultiplayerObservation.Bootstrap.RunTests(); return 0; } catch (Exception error) { Console.Error.WriteLine(error); return 1; } } }
