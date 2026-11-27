using System;
using System.Collections.Generic;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.ActorSystems;
using Sims3.Gameplay.Autonomy;
using Sims3.Gameplay.CAS;
using Sims3.Gameplay.Interactions;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private static bool sPlayerAutonomyPolicyStarted;
        private static bool sPlayerAutonomyPolicyEnforcing;
        private static readonly Dictionary<Sim, bool> sPlayerAutonomyDisabled = new Dictionary<Sim, bool>();
        private static readonly Dictionary<Sim, Autonomy> sPlayerAutonomyInstances = new Dictionary<Sim, Autonomy>();

        private static void StartPlayerAutonomy()
        {
            if (!PlayerModeEnabled) return;
            sPlayerAutonomyPolicyStarted = true;
            EnforcePlayerAutonomy();
        }

        private static void StopPlayerAutonomy()
        {
            sPlayerAutonomyPolicyStarted = false;
            foreach (Sim sim in new List<Sim>(sPlayerAutonomyDisabled.Keys))
                ReleasePlayerAutonomy(sim);
            sPlayerAutonomyDisabled.Clear();
            sPlayerAutonomyInstances.Clear();
        }

        private static void ReleasePlayerAutonomy(Sim sim)
        {
            bool owned;
            Autonomy autonomy;
            if (!sPlayerAutonomyDisabled.TryGetValue(sim, out owned) || !owned) return;
            // Balance only our increment, on the same Autonomy object. The game
            // may also hold counts for social/situation transitions.
            sPlayerAutonomyDisabled.Remove(sim);
            if (!sPlayerAutonomyInstances.TryGetValue(sim, out autonomy)) return;
            sPlayerAutonomyInstances.Remove(sim);
            try
            {
                if (autonomy != null && autonomy.AutonomyDisabled)
                    autonomy.DecrementAutonomyDisabled();
            }
            catch (Exception ex) { SessionPolicyError("player-autonomy-release", ex); }
        }

        private static bool IsPlayerAutonomyChain(InteractionInstance interaction)
        {
            if (interaction == null) return false;
            InteractionFlags flags = interaction.GetInteractionParameters().Flags;
            return (flags & (InteractionFlags.UserDirected | InteractionFlags.Continuation)) != 0 ||
                interaction.GetPriority().Level == InteractionPriorityLevel.UserDirected ||
                interaction.PushedAsContinuation || interaction.LinkedInteractionInstance != null;
        }

        private static bool HasPlayerAutonomyChain(Sim sim, InteractionQueue queue)
        {
            if (WirePositionLocked(NetworkSimId(sim.SimDescription))) return true;
            if (IsPlayerAutonomyChain(sim.CurrentInteraction)) return true;
            foreach (InteractionInstance interaction in queue.InteractionList)
                if (IsPlayerAutonomyChain(interaction)) return true;
            return false;
        }

        private static void EnforcePlayerAutonomy()
        {
            if (!sPlayerAutonomyPolicyStarted || !PlayerModeEnabled || sPlayerAutonomyPolicyEnforcing) return;
            sPlayerAutonomyPolicyEnforcing = true;
            try
            {
                List<Sim> players = new List<Sim>();
                foreach (SimDescription description in new List<SimDescription>(sPlayerSims.Values))
                {
                    Sim sim = description == null ? null : description.CreatedSim;
                    if (sim != null && !sim.HasBeenDestroyed && sim.Autonomy != null) players.Add(sim);
                }
                foreach (Sim previous in new List<Sim>(sPlayerAutonomyDisabled.Keys))
                    if (!players.Contains(previous)) ReleasePlayerAutonomy(previous);

                foreach (Sim sim in players)
                {
                    ulong id = NetworkSimId(sim.SimDescription);
                    try
                    {
                        Autonomy previous;
                        if (sPlayerAutonomyInstances.TryGetValue(sim, out previous) && previous != sim.Autonomy)
                            ReleasePlayerAutonomy(sim);
                        if (!sPlayerAutonomyDisabled.ContainsKey(sim))
                        {
                            // Increment once even if another game system already
                            // holds a count; Stop releases exactly this count.
                            sim.Autonomy.IncrementAutonomyDisabled();
                            sPlayerAutonomyInstances[sim] = sim.Autonomy;
                            sPlayerAutonomyDisabled[sim] = true;
                            Log("session player autonomy locked sim=" + id);
                        }

                        InteractionQueue queue = sim.InteractionQueue;
                        if (queue == null || HasPlayerAutonomyChain(sim, queue)) continue;
                        List<InteractionInstance> pending = new List<InteractionInstance>(queue.InteractionList);
                        foreach (InteractionInstance interaction in pending)
                        {
                            if (interaction == null || interaction.Cancelled) continue;
                            // Cancellation callbacks may add a manual/linked
                            // continuation; check the live queue before each item.
                            if (HasPlayerAutonomyChain(sim, queue)) break;
                            InteractionFlags flags = interaction.GetInteractionParameters().Flags;
                            if ((flags & InteractionFlags.UserDirected) != 0) continue;
                            if (!interaction.Autonomous && (flags & (InteractionFlags.Situation | InteractionFlags.Reaction)) == 0) continue;
                            if (!queue.CancelInteraction(interaction.Id, ExitReason.CanceledByScript)) continue;
                            Log("session player autonomy canceled sim=" + id + " interaction=" + interaction.Id +
                                " type=" + interaction.GetType().FullName + " flags=" + flags +
                                " priority=" + interaction.GetPriority().Level + " reason=CanceledByScript");
                        }
                    }
                    catch (Exception ex) { SessionPolicyError("player-autonomy:" + id, ex); }
                }
            }
            finally { sPlayerAutonomyPolicyEnforcing = false; }
        }
    }
}
