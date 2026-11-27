using System;
using System.Collections.Generic;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.Autonomy;
using Sims3.Gameplay.CAS;
using Sims3.Gameplay.Interactions;

// Execute the production policy against a small simulator fixture. Its public
// game API surface is also checked by check-session-policy-build.js against the
// extracted assemblies; this fixture checks cancellation/ownership decisions.
namespace Sims3.Gameplay.Actors
{
    public enum ExitReason { CanceledByScript = 512 }
    public sealed class Sim
    {
        public bool HasBeenDestroyed;
        public SimDescription SimDescription;
        public Sims3.Gameplay.Autonomy.Autonomy Autonomy = new Sims3.Gameplay.Autonomy.Autonomy();
        public Sims3.Gameplay.ActorSystems.InteractionQueue InteractionQueue = new Sims3.Gameplay.ActorSystems.InteractionQueue();
        public InteractionInstance CurrentInteraction;
    }
}
namespace Sims3.Gameplay.Autonomy
{
    public sealed class Autonomy
    {
        public int Count;
        public bool AutonomyDisabled { get { return Count > 0; } }
        public void IncrementAutonomyDisabled() { ++Count; }
        public void DecrementAutonomyDisabled() { if (Count > 0) --Count; }
    }
}
namespace Sims3.Gameplay.CAS
{
    public sealed class SimDescription { public Sim CreatedSim; public ulong SimDescriptionId; }
}
namespace Sims3.Gameplay.Interactions
{
    [Flags] public enum InteractionFlags : short { None = 0, Autonomous = 1, Continuation = 8, Situation = 16, Reaction = 32, UserDirected = 64 }
    public enum InteractionPriorityLevel { Autonomous = 1, UserDirected = 3 }
    public struct InteractionPriority { public InteractionPriorityLevel Level; }
    public struct InteractionInstanceParameters { public InteractionFlags Flags; }
    public class InteractionInstance
    {
        public ulong Id;
        public bool Cancelled, PushedAsContinuation;
        public InteractionInstance LinkedInteractionInstance;
        public InteractionFlags Flags;
        public InteractionPriorityLevel Priority;
        public bool Autonomous { get { return (Flags & InteractionFlags.Autonomous) != 0; } }
        public InteractionInstanceParameters GetInteractionParameters() { return new InteractionInstanceParameters { Flags = Flags }; }
        public InteractionPriority GetPriority() { return new InteractionPriority { Level = Priority }; }
    }
}
namespace Sims3.Gameplay.ActorSystems
{
    public sealed class InteractionQueue
    {
        public readonly List<InteractionInstance> InteractionList = new List<InteractionInstance>();
        public readonly List<ulong> Canceled = new List<ulong>();
        public ExitReason LastReason;
        public Action<InteractionInstance> OnCancel;
        public bool CancelInteraction(ulong id, ExitReason reason)
        {
            InteractionInstance item = InteractionList.Find(delegate(InteractionInstance entry) { return entry.Id == id; });
            if (item == null) return false;
            LastReason = reason; item.Cancelled = true; Canceled.Add(id); InteractionList.Remove(item);
            if (OnCancel != null) OnCancel(item);
            return true;
        }
    }
}
namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private static bool PlayerModeEnabled = true;
        private static readonly Dictionary<int, SimDescription> sPlayerSims = new Dictionary<int, SimDescription>();
        private static readonly HashSet<ulong> Locks = new HashSet<ulong>();
        private static readonly List<string> Logs = new List<string>();
        private static readonly List<string> Errors = new List<string>();
        private static ulong NetworkSimId(SimDescription sim) { return sim.SimDescriptionId; }
        private static bool WirePositionLocked(ulong sim) { return Locks.Contains(sim); }
        private static void Log(string message) { Logs.Add(message); }
        private static void SessionPolicyError(string component, Exception ex) { Errors.Add(component + ": " + ex); }
        private static void Require(bool condition, string message) { if (!condition) throw new Exception(message); }
        private static Sim Fresh(ulong id)
        {
            Sim sim = new Sim(); sim.SimDescription = new SimDescription { CreatedSim = sim, SimDescriptionId = id }; return sim;
        }
        private static void Reset(params Sim[] players)
        {
            StopPlayerAutonomy(); sPlayerSims.Clear(); Locks.Clear(); Logs.Clear(); PlayerModeEnabled = true;
            for (int i = 0; i < players.Length; ++i) sPlayerSims.Add(i + 1, players[i].SimDescription);
        }
        private static InteractionInstance Item(ulong id, InteractionFlags flags)
        { return new InteractionInstance { Id = id, Flags = flags, Priority = InteractionPriorityLevel.Autonomous }; }

        public static void RunTests()
        {
            Sim first = Fresh(1), second = Fresh(2); first.Autonomy.Count = 2;
            Reset(first, second); StartPlayerAutonomy(); StartPlayerAutonomy(); EnforcePlayerAutonomy();
            Require(first.Autonomy.Count == 3 && second.Autonomy.Count == 1, "increment must occur once per registered Sim");
            PlayerModeEnabled = false; StopPlayerAutonomy();
            Require(first.Autonomy.Count == 2 && second.Autonomy.Count == 0, "stop must release only our own count even after mode changes");

            Sim spontaneous = Fresh(3); Reset(spontaneous);
            spontaneous.InteractionQueue.InteractionList.Add(Item(1, InteractionFlags.Autonomous));
            spontaneous.InteractionQueue.InteractionList.Add(Item(2, InteractionFlags.Situation));
            spontaneous.InteractionQueue.InteractionList.Add(Item(3, InteractionFlags.Reaction));
            StartPlayerAutonomy();
            Require(spontaneous.InteractionQueue.Canceled.Count == 3 && spontaneous.InteractionQueue.LastReason == ExitReason.CanceledByScript,
                "unrequested autonomous, situation and reaction actions must be canceled with script reason");
            Require(Logs.Exists(delegate(string line) { return line.Contains("type=") && line.Contains("flags=Situation"); }), "situation push must be identified in log");

            for (int protection = 0; protection < 6; ++protection)
            {
                Sim sim = Fresh((ulong)(10 + protection)); Reset(sim);
                sim.InteractionQueue.InteractionList.Add(Item(1, InteractionFlags.Autonomous));
                InteractionInstance manual = Item(2, InteractionFlags.None);
                if (protection == 0) manual.Flags = InteractionFlags.UserDirected;
                if (protection == 1) manual.Flags = InteractionFlags.Continuation;
                if (protection == 2) manual.PushedAsContinuation = true;
                if (protection == 3) manual.LinkedInteractionInstance = Item(3, InteractionFlags.None);
                if (protection == 4) manual.Priority = InteractionPriorityLevel.UserDirected;
                if (protection == 5) Locks.Add(sim.SimDescription.SimDescriptionId);
                sim.InteractionQueue.InteractionList.Add(manual); StartPlayerAutonomy();
                Require(sim.InteractionQueue.Canceled.Count == 0, "manual/continuation/linked/wire chain must preserve the entire queue: " + protection);
            }

            Sim running = Fresh(20); Reset(running);
            running.CurrentInteraction = Item(4, InteractionFlags.UserDirected);
            running.InteractionQueue.InteractionList.Add(Item(5, InteractionFlags.Autonomous)); StartPlayerAutonomy();
            Require(running.InteractionQueue.Canceled.Count == 0, "current manual action outside list must protect queue");

            Sim callback = Fresh(21); Reset(callback);
            callback.InteractionQueue.InteractionList.Add(Item(1, InteractionFlags.Autonomous));
            callback.InteractionQueue.InteractionList.Add(Item(2, InteractionFlags.Reaction));
            callback.InteractionQueue.OnCancel = delegate { callback.InteractionQueue.InteractionList.Add(Item(9, InteractionFlags.UserDirected)); };
            StartPlayerAutonomy();
            Require(callback.InteractionQueue.Canceled.Count == 1 && !callback.InteractionQueue.InteractionList[0].Cancelled,
                "new manual action added by cancellation callback must stop further cancellations");

            Sim replaced = Fresh(30); replaced.Autonomy.Count = 1; Reset(replaced); StartPlayerAutonomy();
            Sim replacement = Fresh(30); replaced.SimDescription.CreatedSim = replacement; replacement.SimDescription = replaced.SimDescription;
            EnforcePlayerAutonomy();
            Require(replaced.Autonomy.Count == 1 && replacement.Autonomy.Count == 1, "replacement body must release old instance and acquire new instance");
            Autonomy oldAutonomy = replacement.Autonomy; replacement.Autonomy = new Autonomy(); EnforcePlayerAutonomy();
            Require(oldAutonomy.Count == 0 && replacement.Autonomy.Count == 1, "replacement autonomy object must balance exact original object");
            sPlayerSims.Clear(); EnforcePlayerAutonomy();
            Require(replacement.Autonomy.Count == 0, "unregistered player must release our count");
            Require(Errors.Count == 0, "policy must not swallow unexpected exceptions");
            StopPlayerAutonomy(); Console.WriteLine("PlayerAutonomyPolicy: ownership, chain protections, individual cancellation and reentrancy checks passed");
        }
    }
    public static class PlayerAutonomyPolicyHarness
    {
        public static int Main()
        {
            try { Bootstrap.RunTests(); return 0; }
            catch (Exception ex) { Console.Error.WriteLine(ex); return 1; }
        }
    }
}
