using System;
using System.Collections.Generic;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.CAS;
using Sims3.Gameplay.MapTags;
using Sims3.UI;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private static bool sPlayerMapTagsStarted;
        private static MapTagManager sPlayerMapTagManager;
        private static readonly Dictionary<ulong, PlayerMapTag> sPlayerMapTags = new Dictionary<ulong, PlayerMapTag>();
        private sealed class PlayerMapTag : MapTag
        {
            public PlayerMapTag(Sim target, Sim owner) : base(target, owner) { }
            public override MapTagType TagType { get { return Target == Owner ? MapTagType.SelectedSim : MapTagType.FamilySim; } }
            public override MapTagFilterType FilterType { get { return ~MapTagFilterType.None; } }
            public override bool AlwaysShow { get { return true; } }
            public override bool IsSimInContainer { get { return false; } }
            public override bool IsSimInRabbithole { get { return false; } }
            public override string HoverText
            {
                get
                {
                    Sim target = Target as Sim;
                    if (target == null || target.HasBeenDestroyed) return String.Empty;
                    return target.Household == null ? target.FullName : target.Household.Name + "\n" + target.FullName;
                }
            }
        }

        private static void StartPlayerMapTags()
        { StopPlayerMapTags(); sPlayerMapTagsStarted = PlayerModeEnabled && !MultiplayerSessionFailed; }

        private static void StopPlayerMapTags()
        {
            if (sPlayerMapTagManager != null)
                foreach (PlayerMapTag tag in sPlayerMapTags.Values)
                    try { sPlayerMapTagManager.RemoveTag(tag); } catch { }
            sPlayerMapTags.Clear(); sPlayerMapTagManager = null; sPlayerMapTagsStarted = false;
        }

        private static void PollPlayerMapTags()
        {
            if (!sPlayerMapTagsStarted || !PlayerModeEnabled || MultiplayerSessionFailed) return;
            try
            {
                Sim active = Sim.ActiveActor;
                MapTagManager manager = active == null ? null : active.MapTagManager;
                if (manager == null) return;
                if (manager != sPlayerMapTagManager)
                {
                    bool enabled = sPlayerMapTagsStarted; StopPlayerMapTags(); sPlayerMapTagsStarted = enabled;
                    sPlayerMapTagManager = manager;
                }
                List<ulong> stale = new List<ulong>();
                foreach (KeyValuePair<ulong, PlayerMapTag> item in sPlayerMapTags)
                {
                    SimDescription description = FindNetworkSim(item.Key);
                    if (description == null || description.CreatedSim == null || description.CreatedSim.HasBeenDestroyed || item.Value.Target != description.CreatedSim)
                    { manager.RemoveTag(item.Value); stale.Add(item.Key); }
                }
                foreach (ulong id in stale) sPlayerMapTags.Remove(id);
                foreach (SimDescription description in sPlayerSims.Values)
                {
                    if (description == null || description.CreatedSim == null || description.CreatedSim.HasBeenDestroyed) continue;
                    Sim target = description.CreatedSim;
                    MapTag existing = manager.GetTag(target);
                    PlayerMapTag ours = existing as PlayerMapTag;
                    if (ours == null)
                    {
                        if (existing != null) manager.RemoveTag(existing);
                        ours = new PlayerMapTag(target, active); manager.AddTag(ours);
                    }
                    // Native WinAttachToObj follows the Sim's ObjectGuid.
                    // RefreshTag hides/rebuilds the icon, so leave a valid tag
                    // attached until its actor or manager actually changes.
                    sPlayerMapTags[NetworkSimId(description)] = ours;
                }
            }
            catch (Exception error) { FailMultiplayerSession("PLAYER_MAP_TAGS", error.GetType().Name + ": " + error.Message); }
        }
    }
}
