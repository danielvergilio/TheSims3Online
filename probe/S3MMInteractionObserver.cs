using System;
using Sims3.Gameplay.Interactions;

internal static class S3MM_CompilerMeta
{
    internal static void ApiVersion_3() { }
}

namespace TS3MultiplayerDiagnostics
{
    // Entry gate for the network-owned Sims. The multiplayer package registers
    // its decision callback only while a network world is active.
    public static class S3MMInteractionObserver
    {
        private const string GateKey = "TS3MP.InteractionExecutionGate.v2";
        private const string ReadyKey = "TS3MP.InteractionExecutionHook.v2";
        private const string TargetMethod = "Sims3.Gameplay.Interactions.InteractionInstance:RunInteractionWithoutCleanup";
        private const int SampleLimit = 128;
        private static readonly object Gate = new object();
        private static bool sLoaded;
        private static long sCalls, sCompleted, sThrew, sLogErrors;
        private static string sRun;

        [S3MM.OnLoad]
        public static void Load()
        {
            lock (Gate)
            {
                if (sLoaded) return;
                sRun = DateTime.UtcNow.Ticks.ToString();
                sCalls = sCompleted = sThrew = sLogErrors = 0;
                sLoaded = true;
            }
            bool installed = S3MM.Audit.IsMethodHooked(TargetMethod) && S3MM.Audit.IsMethodBaked(TargetMethod);
            AppDomain.CurrentDomain.SetData(ReadyKey, installed);
            Log("ready target=InteractionInstance.RunInteractionWithoutCleanup installed=" + installed);
        }

        [S3MM.OnUnload]
        public static void Unload()
        {
            lock (Gate)
            {
                if (!sLoaded) return;
                Log("summary calls=" + sCalls + " returned=" + sCompleted + " threw=" + sThrew + " logErrors=" + sLogErrors);
                sLoaded = false;
            }
            AppDomain.CurrentDomain.SetData(ReadyKey, false);
        }

        [S3MM.Hook("Sims3.Gameplay.Interactions.InteractionInstance:RunInteractionWithoutCleanup")]
        public static bool WatchRun(InteractionInstance self)
        {
            long ordinal = 0;
            if (sLoaded)
            {
                lock (Gate) ordinal = ++sCalls;
                if (ordinal <= SampleLimit)
                {
                    try
                    {
                        Log("enter n=" + ordinal + " id=" + (self == null ? "null" : self.Id.ToString())
                            + " type=" + (self == null ? "null" : self.GetType().FullName)
                            + " actor=" + (self == null || self.InstanceActor == null ? "none" : self.InstanceActor.ObjectId.Value.ToString())
                            + " group=" + (self == null ? "none" : self.GroupId.ToString()));
                    }
                    catch { CountLogError(); }
                }
            }

            bool returned = false;
            try
            {
                object registration = AppDomain.CurrentDomain.GetData(GateKey);
                Predicate<InteractionInstance> gate = registration as Predicate<InteractionInstance>;
                if (registration != null && gate == null)
                {
                    Log("gate incompatible registration n=" + ordinal);
                    returned = true;
                    return false;
                }
                if (ordinal <= SampleLimit) Log("gate n=" + ordinal + " active=" + (gate != null));
                if (gate != null)
                {
                    bool allowed = false;
                    try { allowed = gate(self); }
                    catch (Exception error)
                    {
                        Log("gate error n=" + ordinal + " " + error);
                    }
                    if (!allowed)
                    {
                        if (ordinal <= SampleLimit) Log("denied n=" + ordinal);
                        returned = true;
                        return false;
                    }
                }
                // Exactly one forwarding call; exceptions and return values stay EA-owned.
                bool result = S3MM.Chain.CallNext<bool, InteractionInstance>(self);
                returned = true;
                return result;
            }
            finally
            {
                if (ordinal != 0)
                {
                    lock (Gate) { if (returned) ++sCompleted; else ++sThrew; }
                    if (ordinal <= SampleLimit) Log("exit n=" + ordinal + " returned=" + returned);
                }
            }
        }

        private static void CountLogError()
        {
            lock (Gate) ++sLogErrors;
        }

        private static void Log(string message)
        {
            try { S3MM.Log.Info("TS3MP_INTERACTION run=" + sRun + " " + message); }
            catch { CountLogError(); }
        }
    }
}
