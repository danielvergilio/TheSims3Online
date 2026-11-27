using System;

// Precompiled-mod compatibility marker consumed by S3MM API 3.
internal static class S3MM_CompilerMeta
{
    internal static void ApiVersion_3() { }
}

namespace TS3MultiplayerDiagnostics
{
    // Observation only. This assembly is deliberately outside build-probe.js.
    public static class S3MMRoutingObserver
    {
        private const int SampleLimit = 32;
        private const string Prefix = "TS3MP_S3MM ";
        private static readonly object Gate = new object();
        private static volatile bool sLoaded;
        private static long sCalls, sFailed, sErrors, sElapsedMilliseconds;
        private static int sGeneration;
        private static string sRunId = "unloaded";

        [S3MM.OnLoad]
        public static void Load()
        {
            string runId;
            lock (Gate)
            {
                if (sLoaded) return;
                sCalls = sFailed = sErrors = sElapsedMilliseconds = 0;
                ++sGeneration;
                runId = sRunId = System.DateTime.UtcNow.Ticks + "-" + sGeneration;
                sLoaded = true;
            }
            SafeLog(runId, "ready api=3 target=SimRoutingComponent.UpdateWalkStyle() hookStatus=unverified sampleLimit=" + SampleLimit);
        }

        [S3MM.OnUnload]
        public static void Unload()
        {
            string runId, summary;
            lock (Gate)
            {
                if (!sLoaded) return;
                sLoaded = false;
                runId = sRunId;
                summary = "summary calls=" + sCalls + " failed=" + sFailed
                    + " observerErrors=" + sErrors + " dispatchMs=" + sElapsedMilliseconds;
            }
            SafeLog(runId, summary);
        }

        // The pinned API 3 ExampleMod uses this leading-self instance contract.
        // Watchers are chain entries, so forwarding is mandatory even unloaded.
        [S3MM.Watcher("Sims3.Gameplay.Actors.SimRoutingComponent:UpdateWalkStyle")]
        public static void WatchWalkStyle(object self)
        {
            bool observing = sLoaded;
            long ordinal = 0;
            string runId = null;
            int generation = 0, started = 0;
            bool clockAvailable = false;
            if (observing)
            {
                try
                {
                    lock (Gate) { ordinal = ++sCalls; generation = sGeneration; runId = sRunId; }
                    clockAvailable = TryReadClock(out started);
                }
                catch { CountObserverError(); }
            }

            bool completed = false;
            try
            {
                // Exactly once, preserving the receiver. No simulated callback,
                // Sim lookup or gameplay mutation is introduced by this observer.
                // Errors from the original and other hooks propagate unchanged.
                S3MM.Hook.CallNext(self);
                completed = true;
            }
            finally
            {
                if (observing)
                {
                    try
                    {
                        int ended;
                        long elapsed = clockAvailable && TryReadClock(out ended)
                            ? (long)unchecked((uint)ended - (uint)started) : -1L;
                        lock (Gate)
                        {
                            if (generation == sGeneration)
                            {
                                if (!completed) ++sFailed;
                                if (elapsed >= 0) sElapsedMilliseconds += elapsed;
                            }
                        }
                        if (ordinal > 0 && ordinal <= SampleLimit)
                            SafeLog(runId, "sample n=" + ordinal + " completed=" + completed
                                + " dispatchMs=" + elapsed);
                    }
                    catch { CountObserverError(); }
                }
            }
        }

        // This measures the entire forwarded dispatch, not observer overhead.
        // Environment.TickCount is in EA mscorlib; Stopwatch would add System.dll.
        private static bool TryReadClock(out int tick)
        {
            try { tick = System.Environment.TickCount; return true; }
            catch { tick = 0; return false; }
        }

        private static void CountObserverError()
        {
            lock (Gate) { ++sErrors; }
        }

        private static void SafeLog(string runId, string message)
        {
            try { S3MM.Log.Info(Prefix + "run=" + runId + " " + message); }
            catch { CountObserverError(); }
        }
    }
}
