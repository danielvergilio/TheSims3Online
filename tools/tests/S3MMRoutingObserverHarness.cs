using System;
using System.Reflection;
using TS3MultiplayerDiagnostics;

internal static class S3MMRoutingObserverHarness
{
    private static int checks;
    private static void Require(bool condition, string name)
    {
        ++checks;
        if (!condition) throw new Exception("FAIL: " + name);
    }
    private static string LastLine()
    {
        return S3MM.Log.Lines[S3MM.Log.Lines.Count - 1];
    }
    private static void Has(string line, string text, string name)
    {
        Require(line.IndexOf(text, StringComparison.Ordinal) >= 0, name);
    }
    private static string RunFromLine(string line)
    {
        const string marker = "TS3MP_S3MM run=";
        Require(line.StartsWith(marker, StringComparison.Ordinal), "log contains diagnostic run id");
        return line.Substring(marker.Length, line.IndexOf(' ', marker.Length) - marker.Length);
    }
    private static int RunGeneration(string run)
    {
        return Int32.Parse(run.Substring(run.LastIndexOf('-') + 1));
    }
    private static void Reset()
    {
        S3MMRoutingObserver.Unload();
        S3MM.Log.Lines.Clear(); S3MM.Log.Throw = false;
        S3MM.Hook.ForwardCalls = 0; S3MM.Hook.Next = null;
    }
    public static int Main()
    {
        try
        {
            Reset();
            MethodInfo watcher = typeof(S3MMRoutingObserver).GetMethod("WatchWalkStyle");
            Require(watcher.ReturnType == typeof(void) && watcher.IsStatic
                && watcher.GetParameters().Length == 1
                && watcher.GetParameters()[0].ParameterType == typeof(object), "exact leading-self ABI");
            object[] attributes = watcher.GetCustomAttributes(typeof(S3MM.WatcherAttribute), false);
            Require(attributes.Length == 1, "one watcher registration");
            Require(((S3MM.WatcherAttribute)attributes[0]).Target == "Sims3.Gameplay.Actors.SimRoutingComponent:UpdateWalkStyle", "exact target name");

            S3MMRoutingObserver.Load(); S3MMRoutingObserver.Load();
            Require(S3MM.Log.Lines.Count == 1, "repeated load is idempotent");
            Has(LastLine(), "hookStatus=unverified", "load does not claim hook installation");
            object receiver = new object();
            int originalEffects = 0;
            S3MM.Hook.Next = delegate { ++originalEffects; };
            S3MMRoutingObserver.WatchWalkStyle(receiver);
            Require(originalEffects == 1 && S3MM.Hook.ForwardCalls == 1, "original side effect executes once");
            Require(Object.ReferenceEquals(S3MM.Hook.LastSelf, receiver), "receiver identity is unchanged");
            Require(S3MM.Hook.LastArgumentCount == 0, "parameterless instance target receives no extra arguments");
            Has(LastLine(), "sample n=1 completed=True", "successful dispatch is diagnosed");

            object outer = new object(), inner = new object();
            S3MM.Hook.Next = delegate(object self)
            {
                if (Object.ReferenceEquals(self, outer)) S3MMRoutingObserver.WatchWalkStyle(inner);
                ++originalEffects;
            };
            S3MMRoutingObserver.WatchWalkStyle(outer);
            Require(originalEffects == 3 && S3MM.Hook.ForwardCalls == 3, "nested calls preserve both original effects");
            Has(S3MM.Log.Lines[S3MM.Log.Lines.Count - 2], "sample n=3 completed=True", "nested dispatch completes first");
            Has(LastLine(), "sample n=2 completed=True", "outer dispatch completes after nesting");

            Exception originalError = new InvalidOperationException("Original chain failed");
            S3MM.Hook.Next = delegate { throw originalError; };
            Exception seen = null;
            try { S3MMRoutingObserver.WatchWalkStyle(receiver); }
            catch (Exception error) { seen = error; }
            Require(Object.ReferenceEquals(seen, originalError), "original exception propagates unchanged");
            Has(LastLine(), "sample n=4 completed=False", "failed original is diagnosed");

            S3MM.Hook.Next = delegate { ++originalEffects; };
            S3MM.Log.Throw = true;
            int before = S3MM.Hook.ForwardCalls;
            S3MMRoutingObserver.WatchWalkStyle(receiver);
            Require(S3MM.Hook.ForwardCalls == before + 1 && originalEffects == 4,
                "logging failure cannot suppress original side effect");
            S3MM.Log.Throw = false;
            S3MMRoutingObserver.Unload();
            Has(LastLine(), "calls=5 failed=1 observerErrors=1", "summary counts successes and failures");
            S3MMRoutingObserver.Unload();
            int logCount = S3MM.Log.Lines.Count;
            S3MMRoutingObserver.WatchWalkStyle(receiver);
            Require(S3MM.Log.Lines.Count == logCount && originalEffects == 5,
                "unloaded watcher forwards without observation");

            Reset();
            S3MMRoutingObserver.Load();
            string previousRun = RunFromLine(LastLine());
            for (int i = 0; i < 5000; ++i) S3MMRoutingObserver.WatchWalkStyle(receiver);
            Require(S3MM.Hook.ForwardCalls == 5000, "sample limit does not limit gameplay forwarding");
            Require(S3MM.Log.Lines.Count == 33, "logging is bounded to ready plus 32 samples");
            bool sameRun = true;
            foreach (string line in S3MM.Log.Lines)
                if (!line.StartsWith("TS3MP_S3MM run=" + previousRun + " ", StringComparison.Ordinal)) sameRun = false;
            Require(sameRun, "ready and every sample carry the same run id");
            S3MMRoutingObserver.Unload();
            Has(LastLine(), "run=" + previousRun + " summary", "summary carries the completed run id");
            Has(LastLine(), "calls=5000 failed=0 observerErrors=0", "counts continue after sample logging stops");
            S3MMRoutingObserver.Load();
            string nextRun = RunFromLine(LastLine());
            Require(nextRun != previousRun, "two load cycles have distinct run ids");
            Require(RunGeneration(nextRun) == RunGeneration(previousRun) + 1,
                "load generation distinguishes runs even when UTC ticks repeat");
            S3MMRoutingObserver.WatchWalkStyle(null);
            Require(S3MM.Hook.LastSelf == null, "null receiver is forwarded without an invented guard");
            Has(LastLine(), "sample n=1 completed=True", "reload resets counts");
            S3MMRoutingObserver.Unload();
            Has(LastLine(), "calls=1 failed=0 observerErrors=0", "reload summary belongs to new run");
            Console.WriteLine("S3MM observer behavior: " + checks + " checks passed (stubs, not TS3 runtime).");
            return 0;
        }
        catch (Exception error) { Console.Error.WriteLine(error); return 1; }
    }
}
