using System;

namespace TS3MultiplayerObservation
{
    public partial class Bootstrap
    {
        // Independent of the yielding file mailbox at 17000. Native accepts
        // state=2 before displaying the modal error and exiting this process.
        private const int SessionFailureOffset = 21200;
        private const int PlayerBootstrapAttemptLimit = 180;
        private const int PlayerBootstrapPumpLimit = 3600;
        private const int PlayerBootstrapOwnAttemptLimit = 30;
        private const int PlayerBootstrapOwnPumpLimit = 600;
        private static volatile bool sMultiplayerSessionFailed;
        private static string sMultiplayerFailureCode, sMultiplayerFailureReason;

        private static bool MultiplayerSessionFailed { get { return sMultiplayerSessionFailed; } }

        private static unsafe bool MultiplayerSessionRequested
        {
            get { return PlayerModeEnabled || (PlayerConfigurationReady && *(uint*)(sBufferPtr + 12292) == 1); }
        }

        private static unsafe bool MultiplayerWorldActive
        {
            get { return sBufferPtr != null && (*(uint*)(sBufferPtr + SessionFailureOffset + 4) & 3) == 1; }
        }

        private static unsafe void SetMultiplayerWorldState(uint flags)
        {
            if (sBufferPtr == null) return;
            byte* request = sBufferPtr + SessionFailureOffset;
            // Native acknowledges and ignores requests during a normal quit.
            // A new world may reclaim only that acknowledged, quiescent request;
            // pending requests and acknowledgements from an active world stay owned.
            if (flags == 1 && (*(uint*)(request + 4) & 2) != 0 && *(uint*)request == 2) *(uint*)request = 0;
            *(uint*)(request + 4) = flags;
        }

        private static void ResetMultiplayerFailure()
        {
            lock (sPublishLock)
            {
                sMultiplayerSessionFailed = false;
                sMultiplayerFailureCode = sMultiplayerFailureReason = null;
            }
            // Never erase a pending/accepted native request on world teardown.
        }

        private static bool MultiplayerBootstrapDeadlineReached(bool ownReady, bool complete, int attempts, int pumps)
        {
            if (complete) return false;
            return ownReady ? attempts >= PlayerBootstrapAttemptLimit || pumps >= PlayerBootstrapPumpLimit
                : attempts >= PlayerBootstrapOwnAttemptLimit || pumps >= PlayerBootstrapOwnPumpLimit;
        }

        private static void FailMultiplayerSession(string code, string reason)
        {
            if (!MultiplayerSessionRequested && !sMultiplayerSessionFailed) return;
            if (MultiplayerWorldQuitting) return;
            bool first = false;
            lock (sPublishLock)
            {
                if (!sMultiplayerSessionFailed)
                {
                    sMultiplayerFailureCode = String.IsNullOrEmpty(code) ? "MP_FAILURE" : code;
                    sMultiplayerFailureReason = String.IsNullOrEmpty(reason) ? "Falha interna do mod multiplayer." : reason;
                    sNetworkWorldReady = false;
                    sMultiplayerSessionFailed = true;
                    first = true;
                }
            }
            PublishPendingMultiplayerFailure();
            if (first) Log("MULTIPLAYER FATAL code=" + sMultiplayerFailureCode + " reason=" + sMultiplayerFailureReason);
        }

        private static unsafe bool MultiplayerWorldQuitting
        { get { return sBufferPtr != null && (*(uint*)(sBufferPtr + SessionFailureOffset + 4) & 2) != 0; } }

        private static unsafe void PublishPendingMultiplayerFailure()
        {
            if (!sMultiplayerSessionFailed || sBufferPtr == null) return;
            lock (sPublishLock)
            {
                if (!sMultiplayerSessionFailed) return;
                byte* request = sBufferPtr + SessionFailureOffset;
                // This x86 VM omits System.Threading.Thread. Use its supported
                // Monitor fence, as the existing shared ring does; x86 stores
                // preserve payload-before-state order. No yielding operations.
                if (*(uint*)request != 0) return;
                string code = sMultiplayerFailureCode, reason = sMultiplayerFailureReason;
                if (code.Length > 63) code = code.Substring(0, 63);
                if (reason.Length > 1023) reason = reason.Substring(0, 1023);
                WriteNativeText(request + 8, code, 64);
                WriteNativeText(request + 136, reason, 1024);
                *(uint*)request = 1;
            }
        }
    }
}
