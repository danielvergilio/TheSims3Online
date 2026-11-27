using System;
using Sims3.Gameplay.Actors;
using Sims3.Gameplay.CAS;
using Sims3.SimIFace;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        // Separate from the one-shot chat anchor and all existing mailboxes.
        private const int PlayerLabelOffset = 155680;
        private const uint PlayerLabelMagic = 0x314c504d;
        private static int sPlayerLabelSequence;

        private static unsafe void UpdatePlayerNameProjection()
        {
            if (sBufferPtr == null) return;
            byte* header = sBufferPtr + PlayerLabelOffset;
            // Odd while writing. The renderer uses only a complete even frame.
            int sequence = unchecked((sPlayerLabelSequence += 2));
            lock (sPublishLock) { *(int*)(header + 4) = sequence | 1; }
            *(uint*)header = PlayerLabelMagic;
            int count = 0;
            if (PlayerModeEnabled && sNetworkWorldReady && !MultiplayerSessionFailed)
                foreach (System.Collections.Generic.KeyValuePair<int, SimDescription> pair in sPlayerSims)
                {
                    if (count == 8 || pair.Value == null) continue;
                    Sim actor = pair.Value.CreatedSim;
                    if (actor == null || actor.HasBeenDestroyed) continue;
                    Vector2 screen;
                    bool visible = World.GetObjectScreenSpacePos(actor.ObjectId, new Vector3(0f, 2f, 0f), out screen);
                    byte* label = header + 16 + count * 24;
                    *(ulong*)label = PlayerNetworkBase + (ulong)pair.Key;
                    *(float*)(label + 8) = screen.x;
                    *(float*)(label + 12) = screen.y;
                    *(int*)(label + 16) = visible ? 1 : 0;
                    *(int*)(label + 20) = 0;
                    ++count;
                }
            *(int*)(header + 8) = count;
            lock (sPublishLock) { *(int*)(header + 4) = sequence; }
        }
    }
}
