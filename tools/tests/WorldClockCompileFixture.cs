// Compile the production clock against actual EA assemblies while the other
// multiplayer partials are being integrated by separate workers.
using System;
namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        private const ulong PlayerNetworkBase=0x5453335000000000;
        private static bool PlayerNetworkTransportEnabled,PlayerModeEnabled,sNetworkWorldReady,MultiplayerSessionFailed,sPlayerSelected;
        private static int sPlayerSlot;
        private static bool NetworkClockCanRebasePlayers() {return true;}
        private static bool PublishShared(uint type,ulong sim,ulong sequence,ulong ticks) {return true;}
        private static void ScheduleNetworkPump() {}
        private static void Log(string value) {}
        private static void SessionPolicyError(string code,Exception ex) {}
        private static void FailMultiplayerSession(string code,string detail) {}
    }
}
